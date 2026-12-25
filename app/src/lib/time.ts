// Short, plain times. Halifax students, Halifax words.
export const ago = (at: string, now = Date.now()) => {
  const min = Math.max(0, Math.round((now - Date.parse(at)) / 60000));
  return min < 1 ? 'Now' : min < 60 ? `${min} min` : min < 1440 ? `${Math.floor(min / 60)} h` : min < 10080 ? new Date(at).toLocaleDateString('en-CA', { weekday: 'short' }) : new Date(at).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
};
export const clock = (d: Date) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export const shortClock = (d: Date) => clock(d).replace(':00', '');
export const longDay = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
export const weekday = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'long' });
/** 2027-02-16, by this phone's clock */
export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
