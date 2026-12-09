import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { Navbar } from './components/Navbar';
import { BookingProvider } from './context/BookingContext';
import { BookingConfirmation } from './pages/BookingConfirmation';
import { Checkout } from './pages/Checkout';
import { Home } from './pages/Home';
import { MyBookings } from './pages/MyBookings';
import { SeatSelection } from './pages/SeatSelection';

export function App() {
  return (
    <BookingProvider>
      <BrowserRouter>
        <div className="flex min-h-screen flex-col bg-[#07070b] text-zinc-100">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/seats" element={<SeatSelection />} />
              <Route path="/checkout" element={<Checkout />} />
              <Route path="/confirmation" element={<BookingConfirmation />} />
              <Route path="/bookings" element={<MyBookings />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <footer className="border-t border-white/10 bg-[#07070b] py-6 text-center text-xs text-zinc-500">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              CONCERTLY — Live Concert Seat Booking Demo • Connected to FastAPI & PostgreSQL
            </div>
          </footer>
        </div>
        <Toaster
          theme="dark"
          position="top-right"
          offset={72}
          richColors
          toastOptions={{
            style: {
              background: '#11111c',
              border: '1px solid rgba(255,255,255,0.12)',
              color: '#f4f4f5',
            },
          }}
        />
      </BrowserRouter>
    </BookingProvider>
  );
}

export default App;
