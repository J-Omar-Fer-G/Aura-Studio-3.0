/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ChevronRight, 
  ChevronLeft, 
  Star, 
  Calendar, 
  Clock, 
  MapPin, 
  Phone, 
  MessageCircle,
  Instagram, 
  Facebook, 
  ArrowRight,
  CheckCircle2,
  CalendarDays,
  RefreshCw,
  Menu,
  X,
  Sparkles,
  Lock,
  LogOut,
  User as UserIcon,
  Trash2,
  Filter
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import { 
  onAuthStateChanged, 
  signInWithPopup, 
  GoogleAuthProvider, 
  signOut,
  User
} from 'firebase/auth';
import { 
  collection, 
  addDoc,
  setDoc,
  onSnapshot, 
  query, 
  orderBy, 
  serverTimestamp, 
  updateDoc, 
  deleteDoc, 
  doc, 
  Timestamp 
} from 'firebase/firestore';

// --- DATA ---

const SERVICES = [
  {
    id: 'facial-limpieza',
    name: 'Limpieza Profunda Aura',
    description: 'Tratamiento purificante con técnicas de masaje linfático facial para un brillo instantáneo.',
    price: '85€',
    category: 'Facial',
    image: 'https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&q=80&w=800'
  },
  {
    id: 'facial-lifting',
    name: 'Lifting Sin Cirugía',
    description: 'Radiofrecuencia avanzada para reafirmar y redefinir el contorno facial de manera natural.',
    price: '120€',
    category: 'Avanzado',
    image: 'https://images.unsplash.com/photo-1616394584738-fc6e612e71b9?auto=format&fit=crop&q=80&w=800'
  },
  {
    id: 'corporal-maderoterapia',
    name: 'Maderoterapia Reductora',
    description: 'Técnica milenaria para esculpir la silueta, reducir celulitis y mejorar la circulación.',
    price: '95€',
    category: 'Corporal',
    image: 'https://images.unsplash.com/photo-1544161515-4ab6ce6db874?auto=format&fit=crop&q=80&w=800'
  },
  {
    id: 'facial-peeling',
    name: 'Peeling Químico Soft',
    description: 'Renovación celular profunda para tratar manchas, poros y textura irregular de la piel.',
    price: '110€',
    category: 'Facial',
    image: 'https://images.unsplash.com/photo-1512290923902-8a9f81dc236c?auto=format&fit=crop&q=80&w=800'
  }
];

const TESTIMONIALS = [
  {
    name: 'Lucía Varas',
    text: 'Aura Studio no es solo una clínica, es un refugio. Mi piel nunca ha lucido tan luminosa y saludable.',
    role: 'Cliente habitual'
  },
  {
    name: 'Marta Jiménez',
    text: 'El trato es exquisito. Se nota la profesionalidad en cada detalle, desde la música hasta los resultados.',
    role: 'Tratamiento corporal'
  },
  {
    name: 'Elena Sanz',
    text: 'Buscaba resultados naturales y aquí los encontré. El lifting sin cirugía es simplemente increíble.',
    role: 'Tratamiento facial'
  }
];

const AVAILABLE_TIMES = ['09:00', '10:00', '11:00', '12:00', '13:00', '16:00', '17:00', '18:00', '19:00'];

// --- TYPES ---
interface BookingData {
  id?: string;
  service: string;
  date: string;
  time: string;
  name: string;
  email: string;
  phone: string;
  status: 'confirmed' | 'cancelled' | 'completed';
  createdAt: any;
}

// --- COMPONENTS ---

const AdminDashboard = ({ user, bookings, onClose }: { user: User, bookings: BookingData[], onClose: () => void }) => {
  const [filter, setFilter] = useState<'all' | 'confirmed' | 'cancelled' | 'completed'>('all');

  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [reschedulingBooking, setReschedulingBooking] = useState<BookingData | null>(null);
  const [rescheduleData, setRescheduleData] = useState({ date: '', time: '' });

  const filteredBookings = bookings.filter(b => filter === 'all' || b.status === filter);

  const rescheduleBooking = async () => {
    if (!reschedulingBooking || !rescheduleData.date || !rescheduleData.time) return;

    try {
      const oldDate = reschedulingBooking.date;
      const oldTime = reschedulingBooking.time;
      
      await updateDoc(doc(db, 'bookings', reschedulingBooking.id!), {
        date: rescheduleData.date,
        time: rescheduleData.time
      });

      // Enviar correo de reprogramación
      if (reschedulingBooking.email) {
        const serviceName = SERVICES.find(s => s.id === reschedulingBooking.service)?.name || reschedulingBooking.service;
        fetch('/api/send-reschedule', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: reschedulingBooking.email,
            name: reschedulingBooking.name,
            serviceName: serviceName,
            oldDate: oldDate,
            oldTime: oldTime,
            newDate: rescheduleData.date,
            newTime: rescheduleData.time
          })
        }).catch(err => console.error('Error al enviar email de reprogramación:', err));
      }

      setReschedulingBooking(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `bookings/${reschedulingBooking.id}`);
    }
  };

  const updateStatus = async (id: string, status: BookingData['status']) => {
    try {
      await updateDoc(doc(db, 'bookings', id), { status });
      
      // Si la cita fue cancelada, enviar correo de notificación
      if (status === 'cancelled') {
        const booking = bookings.find(b => b.id === id);
        if (booking && booking.email) {
          const serviceName = SERVICES.find(s => s.id === booking.service)?.name || booking.service;
          fetch('/api/send-cancellation', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: booking.email,
              name: booking.name,
              serviceName: serviceName,
              date: booking.date,
              time: booking.time
            })
          }).catch(err => console.error('Error al enviar email de cancelación:', err));
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `bookings/${id}`);
    }
  };

  const deleteBooking = async (id: string) => {
    console.log('Solicitando borrado de reserva:', id);
    if (confirmingId !== id) {
      setConfirmingId(id);
      setTimeout(() => setConfirmingId(null), 5000); // 5 seconds to confirm
      return;
    }

    try {
      await deleteDoc(doc(db, 'bookings', id));
      console.log('Reserva eliminada con éxito:', id);
      setConfirmingId(null);
    } catch (error) {
      console.error('Error al eliminar reserva:', error);
      handleFirestoreError(error, OperationType.DELETE, `bookings/${id}`);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] bg-aura-cream overflow-y-auto"
    >
      <div className="max-w-7xl mx-auto px-6 py-12">
        <div className="flex justify-between items-center mb-12">
          <div>
            <h2 className="text-4xl font-serif italic">Panel de <span className="not-italic">Gestión</span></h2>
            <p className="text-aura-gold text-xs uppercase tracking-widest mt-2">{user.email}</p>
          </div>
          <div className="flex gap-4">
            <button 
              onClick={() => signOut(auth)}
              className="flex items-center gap-2 px-6 py-3 border border-aura-black/10 hover:border-aura-gold transition-colors text-xs uppercase tracking-widest"
            >
              <LogOut size={16} /> Salir
            </button>
            <button 
              onClick={onClose}
              className="bg-aura-black text-white p-3 hover:bg-aura-gold transition-colors"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Rescheduling Backdrop/Modal */}
        <AnimatePresence>
          {reschedulingBooking && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[110] bg-aura-black/60 backdrop-blur-sm flex items-center justify-center p-6"
            >
              <motion.div 
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="bg-white p-10 max-w-md w-full border border-aura-gold/20"
              >
                <div className="flex justify-between items-center mb-8">
                  <h3 className="text-2xl font-serif italic">Reprogramar <span className="not-italic">Cita</span></h3>
                  <button onClick={() => setReschedulingBooking(null)} className="text-aura-dark-gray hover:text-aura-black">
                    <X size={20} />
                  </button>
                </div>
                
                <p className="text-sm text-aura-dark-gray mb-6">
                  Cambiando la cita de <span className="font-bold">{reschedulingBooking.name}</span> para <span className="font-serif italic">{SERVICES.find(s => s.id === reschedulingBooking.service)?.name || reschedulingBooking.service}</span>.
                </p>

                <div className="space-y-6">
                  <div>
                    <label className="text-[10px] uppercase tracking-widest font-bold text-aura-gold block mb-3 italic">Nueva Fecha</label>
                    <input 
                      type="date"
                      className="w-full bg-transparent border-b border-aura-black/20 py-3 text-sm focus:border-aura-gold outline-none"
                      value={rescheduleData.date}
                      min={new Date().toISOString().split('T')[0]}
                      onChange={(e) => setRescheduleData({...rescheduleData, date: e.target.value})}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] uppercase tracking-widest font-bold text-aura-gold block mb-3 italic">Nueva Hora</label>
                    <select 
                      className="w-full bg-transparent border-b border-aura-black/20 py-3 text-sm focus:border-aura-gold outline-none"
                      value={rescheduleData.time}
                      onChange={(e) => setRescheduleData({...rescheduleData, time: e.target.value})}
                    >
                      <option value="">Selecciona una hora</option>
                      {AVAILABLE_TIMES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                </div>

                <div className="flex gap-4 mt-10">
                  <button 
                    onClick={() => setReschedulingBooking(null)}
                    className="flex-1 px-6 py-4 border border-aura-black/10 text-xs uppercase tracking-widest hover:border-aura-gold transition-colors"
                  >
                    Cancelar
                  </button>
                  <button 
                    onClick={rescheduleBooking}
                    disabled={!rescheduleData.date || !rescheduleData.time}
                    className="flex-1 bg-aura-black text-white px-6 py-4 text-xs uppercase tracking-widest hover:bg-aura-gold transition-colors disabled:opacity-50"
                  >
                    Confirmar Cambio
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex flex-col md:flex-row gap-8 mb-8">
          <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white p-6 border border-aura-gold/10 shadow-sm">
              <p className="text-xs uppercase tracking-widest text-aura-gold font-bold mb-2">Total Reservas</p>
              <p className="text-3xl font-serif">{bookings.length}</p>
            </div>
            <div className="bg-white p-6 border border-aura-gold/10 shadow-sm">
              <p className="text-xs uppercase tracking-widest text-aura-gold font-bold mb-2">Pendientes</p>
              <p className="text-3xl font-serif italic">{bookings.filter(b => b.status === 'confirmed').length}</p>
            </div>
            <div className="bg-white p-6 border border-aura-gold/10 shadow-sm">
              <p className="text-xs uppercase tracking-widest text-aura-gold font-bold mb-2">Completadas</p>
              <p className="text-3xl font-serif">{bookings.filter(b => b.status === 'completed').length}</p>
            </div>
          </div>
          
          <div className="flex items-center gap-4 bg-white px-6 py-4 border border-aura-gold/10 shadow-sm">
            <Filter size={16} className="text-aura-gold" />
            <select 
              className="bg-transparent text-sm uppercase tracking-widest font-medium outline-none cursor-pointer"
              value={filter}
              onChange={(e) => setFilter(e.target.value as any)}
            >
              <option value="all">Todas</option>
              <option value="confirmed">Confirmadas</option>
              <option value="completed">Completadas</option>
              <option value="cancelled">Canceladas</option>
            </select>
          </div>
        </div>

        <div className="bg-white border border-aura-gold/10 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-aura-cream/50 text-[10px] uppercase tracking-widest font-bold text-aura-gold border-b border-aura-gold/10">
                  <th className="px-8 py-4">Servicio</th>
                  <th className="px-8 py-4">Cliente</th>
                  <th className="px-8 py-4">Fecha/Hora</th>
                  <th className="px-8 py-4">Estado</th>
                  <th className="px-8 py-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-aura-gold/10">
                {filteredBookings.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-8 py-12 text-center text-aura-dark-gray/40 italic font-serif">No hay reservas que coincidan con el filtro</td>
                  </tr>
                ) : (
                  filteredBookings.map((b) => (
                    <tr key={b.id} className="hover:bg-aura-cream/30 transition-colors">
                      <td className="px-8 py-6">
                        <p className="font-serif italic">{SERVICES.find(s => s.id === b.service)?.name || b.service}</p>
                      </td>
                      <td className="px-8 py-6">
                        <p className="font-medium text-sm">{b.name}</p>
                        <p className="text-xs text-aura-dark-gray/60">{b.email}</p>
                        {b.phone ? (
                          <a 
                            href={`https://wa.me/${b.phone.replace(/\D/g, '')}`} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="text-xs text-aura-gold mt-1 hover:underline flex items-center gap-1"
                          >
                            <MessageCircle size={10} /> {b.phone}
                          </a>
                        ) : (
                          <p className="text-xs text-aura-dark-gray/30 italic mt-1">Sin teléfono</p>
                        )}
                      </td>
                      <td className="px-8 py-6">
                        <div className="flex items-center gap-2 text-sm">
                          <Calendar size={14} className="text-aura-gold" /> {b.date}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-aura-dark-gray/60 mt-1">
                          <Clock size={14} /> {b.time}
                        </div>
                      </td>
                      <td className="px-8 py-6">
                        <span className={`text-[10px] uppercase tracking-widest font-bold px-3 py-1 rounded-full ${
                          b.status === 'confirmed' ? 'bg-green-100 text-green-700' :
                          b.status === 'completed' ? 'bg-blue-100 text-blue-700' :
                          'bg-red-100 text-red-700'
                        }`}>
                          {b.status === 'confirmed' ? 'Confirmada' : b.status === 'completed' ? 'Completada' : 'Cancelada'}
                        </span>
                      </td>
                      <td className="px-8 py-6 text-right">
                        <div className="flex items-center justify-end gap-3">
                          {b.status === 'confirmed' && (
                            <>
                              <button 
                                onClick={() => {
                                  setReschedulingBooking(b);
                                  setRescheduleData({ date: b.date, time: b.time });
                                }}
                                className="text-aura-dark-gray/60 hover:text-aura-gold transition-colors"
                                title="Reprogramar cita"
                              >
                                <CalendarDays size={18} />
                              </button>
                              <button 
                                onClick={() => updateStatus(b.id!, 'completed')}
                                className="text-aura-gold hover:text-aura-black transition-colors"
                                title="Marcar como completada"
                              >
                                <CheckCircle2 size={18} />
                              </button>
                            </>
                          )}
                          {b.status === 'confirmed' && (
                            <button 
                              onClick={() => updateStatus(b.id!, 'cancelled')}
                              className="text-aura-dark-gray/40 hover:text-red-500 transition-colors"
                              title="Cancelar cita"
                            >
                              <X size={18} />
                            </button>
                          )}
                          {confirmingId === b.id ? (
                            <div className="flex items-center gap-2 animate-in fade-in slide-in-from-right-1 duration-300">
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteBooking(b.id!);
                                }}
                                className="bg-red-500 text-white px-3 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider hover:bg-red-600 transition-colors shadow-sm"
                              >
                                Si
                              </button>
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmingId(null);
                                }}
                                className="bg-aura-cream text-aura-black px-3 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border border-aura-black/10 hover:bg-white transition-colors shadow-sm"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button 
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmingId(b.id!);
                                // Auto-reset after 5 seconds if no action
                                setTimeout(() => setConfirmingId(null), 5000);
                              }}
                              className="text-aura-dark-gray/40 hover:text-red-500 hover:bg-red-50 p-2 rounded-lg transition-all duration-300"
                              title="Eliminar registro"
                            >
                              <Trash2 size={18} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

const Navbar = ({ user, onAdminClick }: { user: User | null, onAdminClick: () => void }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <nav className={`fixed w-full z-50 transition-all duration-500 ${scrolled ? 'bg-aura-cream py-4 border-b border-aura-gold/20 shadow-sm' : 'bg-transparent py-8'}`}>
      <div className="max-w-7xl mx-auto px-6 flex justify-between items-center">
        <div className="flex items-center gap-2">
          <span className="text-3xl font-display tracking-widest text-aura-black italic">Aura</span>
          <span className="text-xs tracking-[0.3em] font-medium uppercase text-aura-gold ml-1">Studio</span>
        </div>
        
        <div className="hidden md:flex gap-12 text-xs tracking-widest uppercase font-medium">
          {['Servicios', 'Antes/Después', 'Nosotros', 'Contacto'].map((item) => (
            <a key={item} href={`#${item.toLowerCase()}`} className="hover:text-aura-gold transition-colors">{item}</a>
          ))}
          {user && (
            <button 
              onClick={() => onAdminClick()}
              className="text-aura-gold hover:text-aura-black transition-colors flex items-center gap-2"
            >
              <Lock size={12} /> Gestión
            </button>
          )}
        </div>

        <button 
          onClick={() => document.getElementById('reserva')?.scrollIntoView({ behavior: 'smooth' })}
          className="hidden md:block bg-aura-black text-aura-cream px-8 py-3 text-xs tracking-widest uppercase hover:bg-aura-gold transition-all duration-300"
        >
          Reservar
        </button>

        <button className="md:hidden text-aura-black" onClick={() => setIsOpen(!isOpen)}>
          {isOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {/* Mobile Menu */}
      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="absolute top-full left-0 w-full bg-aura-cream border-b border-aura-gold/20 p-8 flex flex-col gap-6 text-center md:hidden"
          >
            {['Servicios', 'Antes/Después', 'Nosotros', 'Contacto'].map((item) => (
              <a key={item} href={`#${item.toLowerCase()}`} onClick={() => setIsOpen(false)} className="text-sm tracking-widest uppercase font-medium">{item}</a>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
};

const BeforeAfterSlider = () => {
  const [sliderPos, setSliderPos] = useState(50);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleMove = (e: React.MouseEvent | React.TouchEvent) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const position = ((x - rect.left) / rect.width) * 100;
    setSliderPos(Math.min(Math.max(position, 0), 100));
  };

  return (
    <div 
      ref={containerRef}
      className="relative w-full aspect-[4/3] md:aspect-[16/9] overflow-hidden cursor-col-resize select-none"
      onMouseMove={(e) => e.buttons === 1 && handleMove(e)}
      onTouchMove={handleMove}
    >
      <img src="/regenerated_image_1777588177722.png" alt="Después" className="absolute inset-0 w-full h-full object-cover" />
      <div 
        className="absolute inset-0 w-full h-full overflow-hidden" 
        style={{ width: `${sliderPos}%` }}
      >
        <img src="/regenerated_image_1777588177722.png" alt="Antes" className="absolute inset-0 w-full h-full object-cover grayscale brightness-75" style={{ width: `${10000 / sliderPos}%` }} />
      </div>
      <div 
        className="absolute top-0 bottom-0 w-1 bg-aura-cream shadow-xl flex items-center justify-center"
        style={{ left: `${sliderPos}%` }}
      >
        <div className="w-10 h-10 bg-aura-cream rounded-full shadow-lg flex items-center justify-center border border-aura-gold">
          <div className="flex gap-1">
            <div className="w-1 h-1 bg-aura-gold rounded-full" />
            <div className="w-1 h-1 bg-aura-gold rounded-full" />
            <div className="w-1 h-1 bg-aura-gold rounded-full" />
          </div>
        </div>
      </div>
      <div className="absolute bottom-6 left-6 bg-white/20 backdrop-blur-md px-4 py-2 text-aura-cream text-xs uppercase tracking-widest font-medium">Antes</div>
      <div className="absolute bottom-6 right-6 bg-white/20 backdrop-blur-md px-4 py-2 text-aura-cream text-xs uppercase tracking-widest font-medium">Después</div>
    </div>
  );
};

export default function App() {
  const [formData, setFormData] = useState({
    service: '',
    date: '',
    time: '',
    name: '',
    email: '',
    phone: ''
  });
  const [bookings, setBookings] = useState<BookingData[]>([]);
  const [step, setStep] = useState(1);
  const [message, setMessage] = useState('');
  const [user, setUser] = useState<User | null>(null);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  useEffect(() => {
    let unsubscribeBookings: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (u) => {
      setUser(u);
      
      // Solo iniciar el listener si el usuario está autenticado y probablemente es admin
      if (u) {
        const q = query(collection(db, 'bookings'), orderBy('createdAt', 'desc'));
        unsubscribeBookings = onSnapshot(q, (snapshot) => {
          const data = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
          })) as BookingData[];
          setBookings(data);
        }, (error) => {
          // Ignorar errores de permisos si el usuario no es admin pero está logueado
          if (error.code !== 'permission-denied') {
            handleFirestoreError(error, OperationType.LIST, 'bookings');
          }
        });
      } else {
        if (unsubscribeBookings) {
          unsubscribeBookings();
          unsubscribeBookings = null;
        }
        setBookings([]); // Limpiar reservas para no-admins
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeBookings) unsubscribeBookings();
    };
  }, []);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      setIsAdminOpen(true);
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Generar un ID único por slot: 2024-05-10_10:00
    const slotId = `${formData.date}_${formData.time}`;

    try {
      // Usamos setDoc con un ID específico para que las reglas de Firebase 
      // puedan verificar si ya existe ese slot sin necesidad de leer toda la colección.
      await setDoc(doc(db, 'bookings', slotId), {
        ...formData,
        status: 'confirmed',
        createdAt: serverTimestamp()
      });

      // Enviar correo de confirmación a través de nuestra API local
      try {
        const serviceName = SERVICES.find(s => s.id === formData.service)?.name || formData.service;
        await fetch('/api/send-confirmation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: formData.email,
            name: formData.name,
            serviceName: serviceName,
            date: formData.date,
            time: formData.time
          })
        });
      } catch (emailErr) {
        console.error('Error al solicitar envío de email:', emailErr);
      }
      
      setMessage('¡Reserva confirmada! Te hemos enviado un correo con los detalles.');
      setTimeout(() => {
        setMessage('');
        setStep(1);
        setFormData({ service: '', date: '', time: '', name: '', email: '', phone: '' });
      }, 5000);
    } catch (error: any) {
      if (error.code === 'permission-denied' || error.message?.includes('permission-denied')) {
        setMessage('Lo sentimos, este horario ya no está disponible. Por favor, selecciona otro.');
      } else {
        handleFirestoreError(error, OperationType.CREATE, `bookings/${slotId}`);
        setMessage('Hubo un error al procesar tu reserva. Inténtalo de nuevo.');
      }
    }
  };

  return (
    <div className="min-h-screen">
      <Navbar user={user} onAdminClick={() => setIsAdminOpen(true)} />

      {/* HERO SECTION */}
      <header className="relative pt-32 pb-20 md:pt-48 md:pb-32 px-6 overflow-hidden">
        <div className="max-w-7xl mx-auto editorial-grid">
          <div className="col-span-12 lg:col-span-6 flex flex-col justify-center order-2 lg:order-1 relative z-10">
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 1, ease: "easeOut" }}
            >
              <h4 className="text-aura-gold uppercase tracking-[0.4em] text-xs font-bold mb-4 flex items-center gap-3">
                <span className="w-12 h-px bg-aura-gold"></span>
                Aura Studio Estética
              </h4>
              <h1 className="text-6xl md:text-8xl leading-[1.1] mb-8 italic">
                Realza tu <br />
                <span className="font-serif not-italic">belleza</span> natural
              </h1>
              <p className="text-aura-dark-gray/70 text-lg md:text-xl max-w-md mb-10 font-light leading-relaxed">
                Combinamos ciencia avanzada y bienestar holístico en un entorno de lujo diseñado para renovar tu bienestar.
              </p>
              <div className="flex flex-col sm:flex-row gap-6">
                <button 
                  onClick={() => document.getElementById('reserva')?.scrollIntoView({ behavior: 'smooth' })}
                  className="group bg-aura-black text-aura-cream px-10 py-5 text-sm tracking-widest uppercase flex items-center justify-center gap-3 hover:bg-aura-gold transition-all duration-500 shadow-xl"
                >
                  Reservar cita
                  <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
                </button>
              </div>
            </motion.div>
          </div>

          <div className="col-span-12 lg:col-span-6 relative h-[500px] md:h-[700px] order-1 lg:order-2 mb-12 lg:mb-0">
            <motion.div 
              initial={{ opacity: 0, scale: 1.1 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 1.5 }}
              className="absolute inset-0 z-0 bg-aura-gold-light/20 -translate-x-10 translate-y-10"
            />
            <div className="absolute inset-0 overflow-hidden shadow-2xl">
              <motion.img 
                initial={{ scale: 1.2 }}
                animate={{ scale: 1 }}
                transition={{ duration: 2 }}
                src="https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&q=80&w=2000" 
                className="w-full h-full object-cover"
                alt="Luxury Clinic Interior"
              />
            </div>
            <div className="absolute -bottom-6 -left-6 bg-aura-cream p-8 hidden md:block border border-aura-gold/20 shadow-lg max-w-xs">
              <Sparkles className="text-aura-gold mb-4" />
              <p className="text-xs uppercase tracking-widest font-bold text-aura-gold mb-2">Exclusividad</p>
              <p className="text-sm italic font-display">Un espacio pensado para el silencio y la desconexión profunda.</p>
            </div>
          </div>
        </div>
      </header>

      {/* SERVICES SECTION */}
      <section id="servicios" className="py-24 bg-white px-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row justify-between items-end mb-16 gap-8">
            <div className="max-w-xl">
              <h2 className="text-5xl md:text-6xl mb-6 leading-tight italic">
                Nuestros <span className="not-italic font-serif">Servicios</span>
              </h2>
              <p className="text-aura-dark-gray/60 font-light leading-relaxed">
                Tratamientos de autor diseñados tras un diagnóstico personalizado. Utilizamos la tecnología líder en medicina estética.
              </p>
            </div>
            <div className="flex gap-4">
              <button className="w-12 h-12 rounded-full border border-aura-gold flex items-center justify-center hover:bg-aura-gold hover:text-white transition-all">
                <ChevronLeft size={20} />
              </button>
              <button className="w-12 h-12 rounded-full border border-aura-gold flex items-center justify-center hover:bg-aura-gold hover:text-white transition-all">
                <ChevronRight size={20} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {SERVICES.map((service, idx) => (
              <motion.div 
                key={service.id}
                whileHover={{ y: -10 }}
                className={`group relative flex flex-col bg-aura-cream border border-aura-gold/10 overflow-hidden shadow-sm ${idx % 2 !== 0 ? 'lg:translate-y-12' : ''}`}
              >
                <div className="aspect-[4/5] overflow-hidden">
                  <img src={service.image} alt={service.name} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" />
                </div>
                <div className="p-8 flex flex-col flex-grow">
                  <span className="text-[10px] uppercase tracking-[0.3em] text-aura-gold font-bold mb-3">{service.category}</span>
                  <h3 className="text-xl font-serif mb-4 group-hover:text-aura-gold transition-colors italic">{service.name}</h3>
                  <p className="text-sm text-aura-dark-gray/60 font-light mb-6 flex-grow leading-relaxed">
                    {service.description}
                  </p>
                  <div className="flex justify-between items-center pt-6 border-t border-aura-gold/10">
                    <span className="font-serif text-lg">{service.price}</span>
                    <button className="text-aura-black group-hover:translate-x-1 transition-transform">
                      <ArrowRight size={20} />
                    </button>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* BEFORE AFTER SECTION */}
      <section id="antes/después" className="py-24 bg-aura-black text-aura-cream px-6">
        <div className="max-w-7xl mx-auto editorial-grid items-center">
          <div className="col-span-12 lg:col-span-5 mb-16 lg:mb-0">
            <h2 className="text-5xl md:text-6xl mb-8 leading-tight italic">
              Resultados <br />
              <span className="not-italic font-serif">Reales</span>
            </h2>
            <div className="space-y-8">
              <div className="flex gap-6">
                <div className="w-12 h-12 flex-shrink-0 bg-aura-gold/20 flex items-center justify-center italic font-serif text-xl border border-aura-gold/40">1</div>
                <div>
                  <h4 className="text-aura-gold uppercase tracking-widest text-xs font-bold mb-2">Diagnóstico</h4>
                  <p className="text-aura-cream/60 font-light leading-relaxed">Analizamos tu tipo de piel y necesidades estructurales para diseñar un plan a medida.</p>
                </div>
              </div>
              <div className="flex gap-6">
                <div className="w-12 h-12 flex-shrink-0 bg-aura-gold/20 flex items-center justify-center italic font-serif text-xl border border-aura-gold/40">2</div>
                <div>
                  <h4 className="text-aura-gold uppercase tracking-widest text-xs font-bold mb-2">Tratamiento</h4>
                  <p className="text-aura-cream/60 font-light leading-relaxed">Nuestras expertas aplican las técnicas más refinadas en un entorno de absoluta calma.</p>
                </div>
              </div>
              <div className="flex gap-6">
                <div className="w-12 h-12 flex-shrink-0 bg-aura-gold/20 flex items-center justify-center italic font-serif text-xl border border-aura-gold/40">3</div>
                <div>
                  <h4 className="text-aura-gold uppercase tracking-widest text-xs font-bold mb-2">Seguimiento</h4>
                  <p className="text-aura-cream/60 font-light leading-relaxed">Evolucionamos contigo para mantener la salud de tu piel a largo plazo.</p>
                </div>
              </div>
            </div>
          </div>
          <div className="col-span-12 lg:col-span-7 relative">
            <div className="absolute -inset-4 border border-aura-gold/30 -z-10 translate-x-4 translate-y-4" />
            <BeforeAfterSlider />
          </div>
        </div>
      </section>

      {/* ABOUT US SECTION */}
      <section id="nosotros" className="py-24 bg-aura-cream px-6">
        <div className="max-w-7xl mx-auto editorial-grid items-center">
          <div className="col-span-12 md:col-span-6 mb-12 md:mb-0">
            <div className="relative group">
              <div className="aspect-[4/5] overflow-hidden shadow-2xl">
                <img src="https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&q=80&w=1200" alt="Nosotros" className="w-full h-full object-cover transition-transform duration-1000 group-hover:scale-105" />
              </div>
              <div className="absolute top-1/2 -right-12 bg-aura-black text-aura-cream p-12 hidden lg:block transform -translate-y-1/2">
                <h3 className="text-3xl font-serif mb-6 italic leading-snug">El arte de la calma</h3>
                <p className="text-sm font-light leading-loose text-white/70">
                  En Aura Studio entendemos que la belleza no es solo apariencia, es un reflejo de tu estado interior. Por eso hemos creado un sanctum donde el tiempo se detiene.
                </p>
              </div>
            </div>
          </div>
          <div className="col-span-12 md:col-span-5 md:offset-1 flex flex-col justify-center">
            <h2 className="text-[10rem] font-display italic text-aura-gold/10 absolute -z-10 select-none">Aura</h2>
            <h2 className="text-5xl md:text-7xl mb-8 leading-tight font-serif italic">Nuestra <br /><span className="not-italic">Esencia</span></h2>
            <div className="space-y-6 text-aura-dark-gray/70 font-light text-lg leading-relaxed">
              <p>Fundado por un equipo de médicos y esteticistas con una visión común: elevar el bienestar a una experiencia sensorial de lujo.</p>
              <p>Cada rincón de nuestra clínica ha sido diseñado siguiendo principios de arquitectura minimalista para inducir un estado de relajación inmediata desde el momento en que cruzas la puerta.</p>
              <button className="flex items-center gap-3 text-aura-black font-medium tracking-widest text-xs uppercase hover:text-aura-gold transition-colors pt-4">
                Conoce al equipo <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section className="py-24 bg-white px-6 overflow-hidden">
        <div className="max-w-7xl mx-auto text-center mb-20">
          <h2 className="text-4xl font-serif italic mb-2">Vuestros momentos Aura</h2>
          <div className="w-24 h-px bg-aura-gold mx-auto" />
        </div>
        <div className="flex flex-wrap justify-center gap-8">
          {TESTIMONIALS.map((t, idx) => (
            <motion.div 
              key={idx}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.2 }}
              className={`max-w-sm p-12 bg-aura-cream border border-aura-gold/10 relative ${idx % 2 !== 0 ? 'md:translate-y-10' : ''}`}
            >
              <div className="absolute top-0 left-12 -translate-y-1/2 text-5xl font-display text-aura-gold italic">"</div>
              <div className="flex gap-1 mb-6 justify-center">
                {[...Array(5)].map((_, i) => <Star key={i} size={14} fill="#C5A059" color="#C5A059" />)}
              </div>
              <p className="text-aura-dark-gray text-lg italic mb-8 font-light leading-relaxed">
                {t.text}
              </p>
              <div>
                <p className="font-serif text-lg">{t.name}</p>
                <p className="text-[10px] uppercase tracking-widest text-aura-gold font-bold">{t.role}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* BOOKING SECTION */}
      <section id="reserva" className="py-24 bg-aura-black px-6 scroll-mt-24">
        <div className="max-w-5xl mx-auto bg-aura-cream p-1 relative overflow-hidden">
          <div className="absolute inset-0 bg-aura-gold/5" />
          <div className="relative border border-aura-gold/30 p-12 md:p-20">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-16">
              <div>
                <h2 className="text-5xl font-serif italic mb-8">Reserva <br /><span className="not-italic">tu cita</span></h2>
                <div className="space-y-6">
                  <div className="flex items-center gap-4 group">
                    <div className="w-10 h-10 border border-aura-gold/30 flex items-center justify-center group-hover:bg-aura-gold transition-all">
                      <Phone size={18} className="text-aura-gold group-hover:text-white" />
                    </div>
                    <span className="text-sm tracking-widest font-light">+34 912 345 678</span>
                  </div>
                  <div className="flex items-center gap-4 group">
                    <a href="https://wa.me/34600000000" target="_blank" rel="noopener noreferrer" className="flex items-center gap-4 w-full">
                      <div className="w-10 h-10 border border-aura-gold/30 flex items-center justify-center group-hover:bg-aura-gold transition-all">
                        <MessageCircle size={18} className="text-aura-gold group-hover:text-white" />
                      </div>
                      <span className="text-sm tracking-widest font-light">+34 600 000 000 (WhatsApp)</span>
                    </a>
                  </div>
                  <div className="flex items-center gap-4 group">
                    <div className="w-10 h-10 border border-aura-gold/30 flex items-center justify-center group-hover:bg-aura-gold transition-all">
                      <MapPin size={18} className="text-aura-gold group-hover:text-white" />
                    </div>
                    <span className="text-sm tracking-widest font-light">Calle Velázquez 12, Madrid</span>
                  </div>
                  <div className="flex items-center gap-4 group">
                    <div className="w-10 h-10 border border-aura-gold/30 flex items-center justify-center group-hover:bg-aura-gold transition-all">
                      <Clock size={18} className="text-aura-gold group-hover:text-white" />
                    </div>
                    <span className="text-sm tracking-widest font-light">L-V: 09:00 - 20:00 | S: 10:00 - 14:00</span>
                  </div>
                </div>
                
                <div className="mt-12 flex gap-4">
                  <Instagram className="hover:text-aura-gold cursor-pointer transition-colors" />
                  <Facebook className="hover:text-aura-gold cursor-pointer transition-colors" />
                </div>
              </div>

              <div>
                {message ? (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.9 }} 
                    animate={{ opacity: 1, scale: 1 }}
                    className="h-full flex flex-col items-center justify-center text-center p-8 bg-white border border-aura-gold/20"
                  >
                    <CheckCircle2 size={64} className="text-aura-gold mb-6" />
                    <h3 className="text-2xl font-serif mb-4 italic italic">Solicitud recibida</h3>
                    <p className="text-aura-dark-gray/60 font-light leading-relaxed">{message}</p>
                    <button 
                      onClick={() => setMessage('')} 
                      className="mt-8 text-xs uppercase tracking-widest font-bold border-b border-aura-black pb-1 hover:text-aura-gold hover:border-aura-gold transition-all"
                    >
                      Nueva reserva
                    </button>
                  </motion.div>
                ) : (
                  <form onSubmit={handleBooking} className="space-y-8">
                    {step === 1 && (
                      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                        <div>
                          <label className="text-[10px] uppercase tracking-widest font-bold text-aura-gold block mb-3 italic">Servicio</label>
                          <select 
                            required
                            className="w-full bg-transparent border-b border-aura-black/20 py-3 text-sm focus:border-aura-gold outline-none appearance-none font-serif italic"
                            value={formData.service}
                            onChange={(e) => setFormData({...formData, service: e.target.value})}
                          >
                            <option value="">Selecciona un tratamiento</option>
                            {SERVICES.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                          </select>
                        </div>
                        <div className="grid grid-cols-2 gap-6">
                          <div>
                            <label className="text-[10px] uppercase tracking-widest font-bold text-aura-gold block mb-3 italic">Fecha</label>
                            <div className="relative">
                              <input 
                                required
                                type="date"
                                min={new Date().toISOString().split('T')[0]}
                                className="w-full bg-transparent border-b border-aura-black/20 py-3 text-sm focus:border-aura-gold outline-none"
                                value={formData.date}
                                onChange={(e) => setFormData({...formData, date: e.target.value})}
                              />
                            </div>
                          </div>
                          <div>
                            <label className="text-[10px] uppercase tracking-widest font-bold text-aura-gold block mb-3 italic">Hora</label>
                            <select 
                              required
                              className="w-full bg-transparent border-b border-aura-black/20 py-3 text-sm focus:border-aura-gold outline-none appearance-none"
                              value={formData.time}
                              onChange={(e) => setFormData({...formData, time: e.target.value})}
                            >
                              <option value="">Selecciona hora</option>
                              {AVAILABLE_TIMES.map(t => (
                                <option key={t} value={t}>{t}</option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <button 
                          type="button"
                          onClick={() => formData.service && formData.date && formData.time && setStep(2)}
                          className="w-full bg-aura-black text-white py-5 text-xs uppercase tracking-widest hover:bg-aura-gold transition-colors font-bold disabled:opacity-50"
                        >
                          Continuar
                        </button>
                      </motion.div>
                    )}

                    {step === 2 && (
                      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                        <div>
                          <label className="text-[10px] uppercase tracking-widest font-bold text-aura-gold block mb-3 italic">Nombre completo</label>
                          <input 
                            required
                            type="text"
                            placeholder="Tu nombre"
                            className="w-full bg-transparent border-b border-aura-black/20 py-3 text-sm focus:border-aura-gold outline-none italic font-serif"
                            value={formData.name}
                            onChange={(e) => setFormData({...formData, name: e.target.value})}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] uppercase tracking-widest font-bold text-aura-gold block mb-3 italic">Email</label>
                          <input 
                            required
                            type="email"
                            placeholder="hola@ejemplo.com"
                            className="w-full bg-transparent border-b border-aura-black/20 py-3 text-sm focus:border-aura-gold outline-none"
                            value={formData.email}
                            onChange={(e) => setFormData({...formData, email: e.target.value})}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] uppercase tracking-widest font-bold text-aura-gold block mb-3 italic">Teléfono / WhatsApp</label>
                          <input 
                            required
                            type="tel"
                            placeholder="+34 ..."
                            className="w-full bg-transparent border-b border-aura-black/20 py-3 text-sm focus:border-aura-gold outline-none"
                            value={formData.phone}
                            onChange={(e) => setFormData({...formData, phone: e.target.value})}
                          />
                        </div>
                        <div className="flex gap-4">
                          <button 
                            type="button"
                            onClick={() => setStep(1)}
                            className="flex-1 border border-aura-black py-5 text-xs uppercase tracking-widest hover:border-aura-gold hover:text-aura-gold transition-colors font-bold italic"
                          >
                            Volver
                          </button>
                          <button 
                            type="submit"
                            className="flex-[2] bg-aura-black text-white py-5 text-xs uppercase tracking-widest hover:bg-aura-gold transition-colors font-bold"
                          >
                            Confirmar Reserva
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      {/* DASHBOARD MODAL */}
      <AnimatePresence>
        {isAdminOpen && user && (
          <AdminDashboard 
            user={user} 
            bookings={bookings} 
            onClose={() => setIsAdminOpen(false)} 
          />
        )}
      </AnimatePresence>

      <footer className="py-20 bg-aura-cream px-6 border-t border-aura-gold/10">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-12">
          <div className="flex flex-col items-center md:items-start text-center md:text-left">
            <div className="flex items-center gap-2 mb-6">
              <span className="text-4xl font-display tracking-widest text-aura-black italic">Aura</span>
              <span className="text-sm tracking-[0.3em] font-medium uppercase text-aura-gold ml-1">Studio</span>
            </div>
            <p className="text-xs tracking-widest text-aura-dark-gray/40 uppercase">&copy; 2024 Aura Studio. Diseñado para la excelencia.</p>
            <button 
              onClick={() => user ? setIsAdminOpen(true) : handleLogin()}
              className="mt-6 flex items-center gap-2 text-[10px] uppercase tracking-widest font-bold text-aura-gold hover:text-aura-black transition-colors"
              disabled={isLoggingIn}
            >
              <Lock size={12} /> {user ? 'Panel de Gestión' : 'Acceso Personal'}
            </button>
          </div>
          
          <div className="flex flex-wrap justify-center gap-12 text-xs tracking-widest uppercase font-medium">
            <a href="#" className="hover:text-aura-gold whitespace-nowrap transition-colors">Privacidad</a>
            <a href="#" className="hover:text-aura-gold whitespace-nowrap transition-colors">Aviso Legal</a>
            <a href="#" className="hover:text-aura-gold whitespace-nowrap transition-colors">Cookies</a>
            <a href="#" className="hover:text-aura-gold whitespace-nowrap transition-colors">Trabaja con nosotros</a>
          </div>

          <div className="flex gap-8">
            <Instagram size={20} className="hover:text-aura-gold cursor-pointer transition-colors" />
            <Facebook size={20} className="hover:text-aura-gold cursor-pointer transition-colors" />
          </div>
        </div>
      </footer>
    </div>
  );
}
