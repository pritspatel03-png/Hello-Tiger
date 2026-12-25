import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'Hello Tiger', description: "Valentine's matching for Dalhousie students, 18+. Independent student project." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
