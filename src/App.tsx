/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { auth, signInWithGoogle, db, handleFirestoreError, OperationType } from './lib/firebase';
import { onAuthStateChanged, User, signOut } from 'firebase/auth';
import { 
  collection, 
  query, 
  onSnapshot, 
  addDoc, 
  serverTimestamp, 
  deleteDoc, 
  doc,
  limit,
  orderBy
} from 'firebase/firestore';
import { format, addDays, startOfToday, isSameDay, parseISO } from 'date-fns';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Calendar as CalendarIcon, 
  Clock, 
  LogOut, 
  User as UserIcon, 
  CheckCircle2, 
  X, 
  ListOrdered,
  CalendarDays,
  ShieldAlert,
  PlusCircle,
  Trash2
} from 'lucide-react';

// Types
interface Appointment {
  id: string;
  userId: string;
  userName: string;
  date: string;
  timeSlot: string;
  status: string;
}

interface AvailableSlot {
  id: string;
  date: string;
  timeSlot: string;
}

const ADMIN_EMAIL = 'shmmemon2014@gmail.com';

const PRESET_TIME_SLOTS = [
  "09:00 AM - 10:00 AM",
  "10:00 AM - 11:00 AM",
  "11:00 AM - 12:00 PM",
  "12:00 PM - 01:00 PM",
  "02:00 PM - 03:00 PM",
  "03:00 PM - 04:00 PM",
  "04:00 PM - 05:00 PM"
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [availableSlots, setAvailableSlots] = useState<AvailableSlot[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date>(startOfToday());
  const [view, setView] = useState<'calendar' | 'my-bookings' | 'admin'>('calendar');
  const [bookingInProgress, setBookingInProgress] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  
  // Admin form state
  const [newSlotDate, setNewSlotDate] = useState(format(startOfToday(), 'yyyy-MM-dd'));
  const [newSlotTime, setNewSlotTime] = useState(PRESET_TIME_SLOTS[0]);

  const isAdmin = user?.email === ADMIN_EMAIL;

  useEffect(() => {
    if (showSuccess) {
      const timer = setTimeout(() => setShowSuccess(false), 5000);
      return () => clearTimeout(timer);
    }
  }, [showSuccess]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) {
      setAppointments([]);
      setAvailableSlots([]);
      return;
    }

    // Listener for ALL appointments
    const apptsPath = 'appointments';
    const qAppts = query(collection(db, apptsPath), orderBy('date', 'asc'));
    const unsubscribeAppts = onSnapshot(qAppts, (snapshot) => {
      const data = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Appointment));
      setAppointments(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, apptsPath);
    });

    // Listener for available slots
    const slotsPath = 'availableSlots';
    const qSlots = query(collection(db, slotsPath), orderBy('date', 'asc'));
    const unsubscribeSlots = onSnapshot(qSlots, (snapshot) => {
      const data = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as AvailableSlot));
      setAvailableSlots(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, slotsPath);
    });

    return () => {
      unsubscribeAppts();
      unsubscribeSlots();
    };
  }, [user]);

  const handleLogin = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error(err);
    }
  };

  const handleLogout = () => signOut(auth);

  const bookSlot = async (slot: string) => {
    if (!user) return;
    setBookingInProgress(true);
    const dateStr = format(selectedDate, 'yyyy-MM-dd');
    const path = 'appointments';
    
    try {
      await addDoc(collection(db, path), {
        userId: user.uid,
        userName: user.displayName || 'Anonymous',
        date: dateStr,
        timeSlot: slot,
        status: 'booked',
        createdAt: serverTimestamp()
      });
      setShowSuccess(true);
      setView('my-bookings');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setBookingInProgress(false);
    }
  };

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const cancelBooking = async (id: string) => {
    if (!id) return;
    
    setBookingInProgress(true);
    const path = `appointments/${id}`;
    console.log("Initiating deletion for:", path);

    try {
      await deleteDoc(doc(db, 'appointments', id));
      console.log("Delete successful");
      setConfirmDeleteId(null);
      // Optional: show a mini success toast or just let the list update
    } catch (err: any) {
      console.error("Detailed Deletion Error:", err);
      const errorMessage = err.message || 'Unknown error';
      if (err.code === 'permission-denied') {
        alert('Permission Denied: You are not authorized to delete this booking.');
      } else {
        alert(`Failed to cancel: ${errorMessage}`);
      }
    } finally {
      setBookingInProgress(false);
    }
  };

  // Admin Actions
  const addSlot = async () => {
    if (!isAdmin) return;
    const path = 'availableSlots';
    try {
      await addDoc(collection(db, path), {
        date: newSlotDate,
        timeSlot: newSlotTime,
        createdAt: serverTimestamp()
      });
      alert('Time slot added successfully.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const deleteSlot = async (id: string) => {
    if (!isAdmin) return;
    const path = `availableSlots/${id}`;
    try {
      await deleteDoc(doc(db, 'availableSlots', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-white text-blue-600 gap-4">
        <div className="relative">
          <motion.div 
            className="w-16 h-16 border-4 border-blue-100 border-t-blue-600 rounded-full"
            animate={{ rotate: 360 }}
            transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
          />
          <div className="absolute inset-0 flex items-center justify-center">
            <Clock size={24} className="text-blue-600" />
          </div>
        </div>
        <p className="font-bold text-blue-900 animate-pulse">Loading...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center p-4 text-left overflow-hidden relative" dir="ltr">
        {/* Background Decorations */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-blue-50 rounded-full -mr-32 -mt-32 blur-3xl opacity-50" />
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-blue-50 rounded-full -ml-48 -mb-48 blur-3xl opacity-50" />
        
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="max-w-md w-full text-center space-y-8 relative z-10"
        >
          <div className="flex justify-center">
            <motion.div 
              initial={{ rotate: -10 }}
              animate={{ rotate: 10 }}
              transition={{ repeat: Infinity, duration: 2, repeatType: "mirror" }}
              className="p-6 bg-blue-600 shadow-xl shadow-blue-200 rounded-3xl text-white"
            >
              <CalendarDays size={64} />
            </motion.div>
          </div>
          <div className="space-y-4">
            <h1 className="text-5xl font-bold text-blue-900 font-sans tracking-tight">Waqt Booking</h1>
            <p className="text-gray-500 text-lg leading-relaxed">
              Simple and fast appointment booking system. Choose your preferred time and book in just one click.
            </p>
          </div>
          <button
            onClick={handleLogin}
            className="w-full flex items-center justify-center gap-3 bg-blue-600 hover:bg-blue-700 text-white font-bold py-5 px-6 rounded-2xl transition-all shadow-xl shadow-blue-100 hover:shadow-blue-200 transform hover:-translate-y-1 active:scale-95"
          >
            <UserIcon size={24} />
            Continue with Google
          </button>
        </motion.div>
      </div>
    );
  }

  const dateStr = format(selectedDate, 'yyyy-MM-dd');
  const bookedSlotsOnSelectedDate = appointments
    .filter(a => a.date === dateStr)
    .map(a => a.timeSlot);

  // Use DB slots if available, otherwise fallback to preset (for initial demo)
  const slotsToShow = availableSlots.length > 0 
    ? availableSlots.filter(s => s.date === dateStr).map(s => s.timeSlot)
    : PRESET_TIME_SLOTS;

  const myBookings = appointments.filter(a => a.userId === user.uid);

  return (
    <div className="min-h-screen bg-blue-50/20 font-sans text-left" dir="ltr">
      {/* Success Notification */}
      <AnimatePresence>
        {showSuccess && (
          <motion.div 
            initial={{ opacity: 0, y: -50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -50 }}
            className="fixed top-20 left-4 right-4 z-50 flex justify-center pointer-events-none"
          >
            <div className="bg-green-600 text-white px-8 py-4 rounded-2xl shadow-2xl flex items-center gap-4 border border-green-500 pointer-events-auto">
              <div className="bg-white/20 p-2 rounded-full">
                <CheckCircle2 size={24} />
              </div>
              <div>
                <p className="font-bold">Booking Successful!</p>
                <p className="text-xs text-green-50 opacity-90">Your appointment has been saved successfully.</p>
              </div>
              <button onClick={() => setShowSuccess(false)} className="ml-4 hover:scale-110 transition-transform">
                <X size={20} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Navigation */}
      <header className="bg-white/80 backdrop-blur-md border-b border-blue-100 sticky top-0 z-40">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-blue-600 text-white p-1.5 rounded-lg">
              <Clock size={20} />
            </div>
            <h1 className="text-xl font-bold text-blue-900">Waqt Booking</h1>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2 text-gray-700 font-medium">
              {isAdmin && <span className="bg-blue-100 text-blue-700 text-[10px] px-2 py-0.5 rounded-full font-bold">Admin</span>}
              <span className="text-sm">{user.displayName}</span>
              {user.photoURL && (
                <img src={user.photoURL} alt="" className="w-8 h-8 rounded-full border border-blue-200" />
              )}
            </div>
            <button 
              onClick={handleLogout}
              className="text-gray-400 hover:text-red-500 transition-colors"
              title="Logout"
            >
              <LogOut size={20} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-4 pb-24">
        {/* View Switcher */}
        <div className="flex bg-white p-1 rounded-2xl shadow-sm border border-blue-100 mb-8 overflow-hidden">
          <button
            onClick={() => setView('calendar')}
            className={`flex-1 py-3 px-4 rounded-xl font-bold transition-all flex items-center justify-center gap-2 ${
              view === 'calendar' ? 'bg-blue-600 text-white shadow-md' : 'text-gray-500 hover:bg-blue-50'
            }`}
          >
            <CalendarIcon size={18} />
            Calendar
          </button>
          <button
            onClick={() => setView('my-bookings')}
            className={`flex-1 py-3 px-4 rounded-xl font-bold transition-all flex items-center justify-center gap-2 ${
              view === 'my-bookings' ? 'bg-blue-600 text-white shadow-md' : 'text-gray-500 hover:bg-blue-50'
            }`}
          >
            <ListOrdered size={18} />
            My Bookings
            {myBookings.length > 0 && (
              <span className={`inline-flex items-center justify-center w-5 h-5 text-[10px] rounded-full ${
                view === 'my-bookings' ? 'bg-white text-blue-600' : 'bg-blue-100 text-blue-600'
              }`}>
                {myBookings.length}
              </span>
            )}
          </button>
          {isAdmin && (
            <button
              onClick={() => setView('admin')}
              className={`flex-1 py-3 px-4 rounded-xl font-bold transition-all flex items-center justify-center gap-2 ${
                view === 'admin' ? 'bg-blue-600 text-white shadow-md' : 'text-gray-500 hover:bg-blue-50'
              }`}
            >
              <ShieldAlert size={18} />
              Admin Panel
            </button>
          )}
        </div>

        <AnimatePresence mode="wait">
          {view === 'calendar' ? (
            <motion.div
              key="calendar"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="space-y-8"
            >
              {/* Date Selection */}
              <section className="bg-white p-6 rounded-3xl shadow-sm border border-blue-100">
                <h2 className="text-xl font-bold text-gray-800 mb-6 border-l-4 border-blue-600 pl-3">Select Date</h2>
                <div className="flex gap-3 overflow-x-auto pb-4 no-scrollbar">
                  {[...Array(14)].map((_, i) => {
                    const date = addDays(startOfToday(), i);
                    const isSelected = isSameDay(date, selectedDate);
                    return (
                      <button
                        key={i}
                        onClick={() => setSelectedDate(date)}
                        className={`flex-shrink-0 w-20 py-4 px-2 rounded-2xl flex flex-col items-center gap-1 transition-all border ${
                          isSelected 
                            ? 'bg-blue-600 border-blue-600 text-white shadow-lg shadow-blue-200 transform scale-105' 
                            : 'bg-white border-gray-100 text-gray-500 hover:border-blue-200'
                        }`}
                      >
                        <span className="text-xs uppercase font-medium">{format(date, 'eee')}</span>
                        <span className="text-2xl font-bold">{format(date, 'dd')}</span>
                        <span className="text-[10px]">{format(date, 'MMM')}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Time Slots */}
              <section className="space-y-4">
                <h2 className="text-xl font-bold text-gray-800 border-l-4 border-blue-600 pl-3">Available Time Slots</h2>
                <div className="grid grid-cols-1 gap-3">
                  {slotsToShow.length === 0 ? (
                    <div className="bg-white p-12 rounded-3xl text-center border border-dashed border-blue-100 text-gray-400">
                      No time slots available for this date.
                    </div>
                  ) : (
                    slotsToShow.map((slot, i) => {
                      const isBooked = bookedSlotsOnSelectedDate.includes(slot);
                      if (isBooked) return null;

                      return (
                        <motion.button
                          key={slot}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.05 }}
                          disabled={bookingInProgress}
                          onClick={() => bookSlot(slot)}
                          className="group flex items-center justify-between bg-white p-5 rounded-2xl border border-blue-100 hover:border-blue-300 hover:shadow-md transition-all text-left"
                        >
                          <div className="flex items-center gap-4">
                            <div className="p-3 bg-blue-50 text-blue-600 rounded-xl group-hover:bg-blue-600 group-hover:text-white transition-colors">
                              <Clock size={20} />
                            </div>
                            <div className="text-left">
                              <p className="font-bold text-gray-800">{slot}</p>
                              <p className="text-xs text-gray-500">Available for professional consultation</p>
                            </div>
                          </div>
                          <div className="px-4 py-2 bg-blue-100 text-blue-700 rounded-lg text-sm font-bold group-hover:bg-blue-600 group-hover:text-white transition-colors">
                            Book Now
                          </div>
                        </motion.button>
                      );
                    })
                  )}
                </div>
              </section>
            </motion.div>
          ) : view === 'my-bookings' ? (
            <motion.div
              key="bookings"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="space-y-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold text-blue-900 border-l-4 border-blue-600 pl-3">Your Appointments</h2>
                <span className="bg-blue-100 text-blue-700 px-4 py-1 rounded-full text-sm font-bold">
                  Total: {myBookings.length}
                </span>
              </div>

              {myBookings.length === 0 ? (
                <div className="bg-white p-20 rounded-[2.5rem] text-center border-2 border-dashed border-blue-100">
                  <div className="flex justify-center mb-6">
                    <div className="relative">
                      <div className="p-8 bg-blue-50 rounded-full text-blue-200">
                        <CalendarIcon size={80} />
                      </div>
                      <div className="absolute top-0 left-0 p-3 bg-white rounded-full text-blue-300 shadow-sm">
                        <PlusCircle size={24} />
                      </div>
                    </div>
                  </div>
                  <h3 className="text-2xl font-bold text-blue-900 mb-2">No Bookings Found</h3>
                  <p className="text-gray-400 max-w-xs mx-auto text-lg leading-relaxed">
                    You haven't booked any time slots yet. Visit the calendar to pick your first slot.
                  </p>
                  <button 
                    onClick={() => setView('calendar')}
                    className="mt-8 bg-blue-600 text-white px-10 py-4 rounded-2xl font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-50"
                  >
                    View Calendar
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {myBookings.sort((a, b) => a.date.localeCompare(b.date)).map((booking) => (
                    <motion.div 
                      key={booking.id}
                      layout
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-white p-6 rounded-3xl border border-blue-50 shadow-sm hover:shadow-xl hover:shadow-blue-50/50 transition-all flex flex-col gap-4 relative group"
                    >
                      <div className="flex items-start justify-between">
                        <div className="p-3 bg-blue-600 text-white rounded-2xl shadow-lg shadow-blue-100">
                          <Clock size={24} />
                        </div>
                        <div className="flex flex-col items-start text-left">
                          <span className="px-3 py-1 bg-green-50 text-green-600 text-xs font-bold rounded-full border border-green-100">
                            Booked
                          </span>
                        </div>
                      </div>
                      
                      <div className="space-y-1 text-left">
                        <p className="text-2xl font-bold text-gray-800 tracking-tight">{booking.timeSlot}</p>
                        <p className="text-blue-600 font-bold flex items-center gap-2">
                          <CalendarIcon size={16} />
                          {format(parseISO(booking.date), 'EEEE, d MMMM yyyy')}
                        </p>
                      </div>

                      <div className="pt-4 mt-2 border-t border-gray-50 flex items-center justify-between">
                        <div className="flex items-center gap-2 text-gray-400 text-sm">
                          <CheckCircle2 size={16} className="text-green-500" />
                          <span>Confirmed</span>
                        </div>
                        {confirmDeleteId === booking.id ? (
                          <div className="flex items-center gap-2 animate-pulse">
                            <button
                              onClick={() => cancelBooking(booking.id)}
                              disabled={bookingInProgress}
                              className="text-red-600 text-xs font-bold px-3 py-1 bg-red-50 rounded-lg hover:bg-red-100"
                            >
                              Confirm?
                            </button>
                            <button
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-gray-400 text-xs font-bold px-2 py-1"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmDeleteId(booking.id)}
                            className="flex items-center gap-1 text-gray-400 hover:text-red-500 transition-all font-bold text-sm px-3 py-2 rounded-xl hover:bg-red-50"
                          >
                            <X size={18} />
                            Cancel
                          </button>
                        )}
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="admin"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="space-y-12"
            >
              {/* Add New Slot Section */}
              <section className="bg-white p-6 rounded-3xl shadow-sm border border-blue-100">
                <h2 className="text-xl font-bold text-blue-900 mb-6 flex items-center gap-2">
                  <PlusCircle size={24} />
                  Create New Time Slot
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-gray-500 block ml-2">Date</label>
                    <input 
                      type="date" 
                      value={newSlotDate}
                      onChange={(e) => setNewSlotDate(e.target.value)}
                      className="w-full bg-blue-50 border-none rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-gray-500 block ml-2">Time</label>
                    <select 
                      value={newSlotTime}
                      onChange={(e) => setNewSlotTime(e.target.value)}
                      className="w-full bg-blue-50 border-none rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                    >
                      {PRESET_TIME_SLOTS.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  <div className="flex items-end">
                    <button 
                      onClick={addSlot}
                      className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-6 rounded-xl transition-all shadow-md active:scale-95"
                    >
                      Add Slot
                    </button>
                  </div>
                </div>
              </section>

              {/* All Bookings Section */}
              <section className="space-y-4">
                <h2 className="text-xl font-bold text-gray-800 border-l-4 border-blue-600 pl-3">All User Bookings</h2>
                <div className="overflow-x-auto bg-white rounded-3xl border border-blue-100 shadow-sm">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="bg-blue-50/50 border-b border-blue-100">
                        <th className="p-4 text-xs font-bold text-blue-700">User</th>
                        <th className="p-4 text-xs font-bold text-blue-700">Date</th>
                        <th className="p-4 text-xs font-bold text-blue-700">Time Slot</th>
                        <th className="p-4 text-xs font-bold text-blue-700">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-blue-50">
                      {appointments.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="p-12 text-center text-gray-400 italic">No bookings exist.</td>
                        </tr>
                      ) : (
                        appointments.map(appt => (
                          <tr key={appt.id} className="hover:bg-blue-50/20 transition-colors">
                            <td className="p-4 text-sm font-medium">{appt.userName}</td>
                            <td className="p-4 text-sm">{format(parseISO(appt.date), 'd MMM yyyy')}</td>
                            <td className="p-4 text-sm font-mono">{appt.timeSlot}</td>
                            <td className="p-4">
                              {confirmDeleteId === appt.id ? (
                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={() => cancelBooking(appt.id)}
                                    className="text-red-600 text-[10px] font-bold bg-red-50 px-2 py-1 rounded"
                                  >
                                    Yes
                                  </button>
                                  <button
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="text-gray-400 text-[10px]"
                                  >
                                    No
                                  </button>
                                </div>
                              ) : (
                                <button 
                                  onClick={() => setConfirmDeleteId(appt.id)}
                                  className="text-red-400 hover:text-red-600 p-2 rounded-lg hover:bg-red-50 transition-all"
                                >
                                  <Trash2 size={18} />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Manage Available Slots */}
              <section className="space-y-4">
                <h2 className="text-xl font-bold text-gray-800 border-l-4 border-blue-600 pl-3">Manage Time Slots</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {availableSlots.map(slot => (
                    <div key={slot.id} className="bg-white p-4 rounded-2xl border border-blue-100 flex items-center justify-between shadow-sm">
                      <div>
                        <p className="text-xs text-blue-600 font-bold">{format(parseISO(slot.date), 'EEE, d MMM')}</p>
                        <p className="text-sm font-mono text-gray-700">{slot.timeSlot}</p>
                      </div>
                      <button 
                        onClick={() => deleteSlot(slot.id)}
                        className="text-gray-300 hover:text-red-500 hover:bg-red-50 p-2 rounded-xl transition-all"
                      >
                        <X size={18} />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer className="fixed bottom-0 left-0 right-0 p-4 bg-white/80 backdrop-blur-md border-t border-blue-100 sm:hidden z-40">
        <div className="flex items-center justify-between max-w-md mx-auto">
          <div className="text-sm font-bold text-blue-900">
            {format(selectedDate, 'd MMMM')}
          </div>
          <div className="text-xs text-gray-500">
            {slotsToShow.length - bookedSlotsOnSelectedDate.length} Slots Available
          </div>
        </div>
      </footer>
    </div>
  );
}

