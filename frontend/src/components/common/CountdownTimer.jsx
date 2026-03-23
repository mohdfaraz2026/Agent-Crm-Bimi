import React, { useState, useEffect } from 'react';

const CountdownTimer = ({ targetDate, variant = 'card' }) => {
  const [timeLeft, setTimeLeft] = useState(null);

  useEffect(() => {
    const calculateTimeLeft = () => {
      const difference = new Date(targetDate) - new Date();
      if (difference <= 0) return null;

      return {
        days: Math.floor(difference / (1000 * 60 * 60 * 24)),
        hours: Math.floor((difference / (1000 * 60 * 60)) % 24),
        minutes: Math.floor((difference / 1000 / 60) % 60),
        seconds: Math.floor((difference / 1000) % 60),
      };
    };

    setTimeLeft(calculateTimeLeft());
    const timer = setInterval(() => {
      setTimeLeft(calculateTimeLeft());
    }, 1000);

    return () => clearInterval(timer);
  }, [targetDate]);

  if (!timeLeft) return null;

  if (variant === 'card') {
    return (
      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-blue-600 bg-blue-50 px-2 py-1 rounded-md">
        <span className="w-4 text-center">{timeLeft.days}d</span>
        <span>:</span>
        <span className="w-4 text-center">{String(timeLeft.hours).padStart(2, '0')}h</span>
        <span>:</span>
        <span className="w-4 text-center">{String(timeLeft.minutes).padStart(2, '0')}m</span>
      </div>
    );
  }

  // Simple Modal Variant
  return (
    <div className="grid grid-cols-4 gap-2 sm:gap-4 w-full max-w-lg">
      {[
        { label: 'Days', value: timeLeft.days },
        { label: 'Hours', value: timeLeft.hours },
        { label: 'Mins', value: timeLeft.minutes },
        { label: 'Secs', value: timeLeft.seconds },
      ].map((item) => (
        <div key={item.label} className="bg-slate-100 rounded-xl p-3 sm:p-5 text-center flex flex-col items-center justify-center">
          <div className="text-2xl sm:text-4xl font-bold text-slate-800 leading-none">
            {String(item.value).padStart(2, '0')}
          </div>
          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1 sm:mt-2">
            {item.label}
          </div>
        </div>
      ))}
    </div>
  );
};

export default CountdownTimer;
