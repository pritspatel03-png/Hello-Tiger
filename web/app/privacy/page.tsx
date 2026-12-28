export default function Privacy() {
  return (
    <main>
      <h1>Privacy</h1>
      <p><b>Draft. A legal clinic must read this before sign-ups open.</b></p>
      <h2>What we keep</h2>
      <ul>
        <li>Your Dal email, first name, faculty, year and birth date.</li>
        <li>Who you want to meet, what you are looking for, and your quiz answers. Used for matching and never shown.</li>
        <li>A scrambled form of your password, and which devices are logged in.</li>
        <li>If you connect a calendar: only when you are busy, never what for. The key to it is stored locked, and goes when you disconnect it. If you also switch on “Add my dates”, we make one calendar called Hello Tiger dates in your Google account and only write there.</li>
        <li>Your free times and any busy times you add. Private, unless you share your week. You pick each match who sees it, one by one, and can stop any time. Sharing ends by itself on Sunday.</li>
        <li>Up to three photos, three prompts and optional voice notes. Only your matches see them. A program on our own server checks each photo for nudity, and a person looks when it isn’t sure. The same goes for up to three Spotify links.</li>
        <li>One selfie, which a person on our team compares with your photo. It is deleted when decided, or within 24 hours. No face recognition.</li>
        <li>Secret crushes, stored as a scrambled code.</li>
        <li>Game answers and drawings, shown to your match once you have both played.</li>
        <li>What you tell us after a date. Our team can read it, your match cannot.</li>
        <li>Chat messages, voice notes, blocks and reports. We read a message only when someone attaches it to a report.</li>
      </ul>
      <h2>Where</h2>
      <p>With Supabase in Canada. The home page and sign up use Cloudflare to stop bots. Passwords are checked against Have I Been Pwned with only the first five letters of a scrambled copy. GIFs come from KLIPY through our server, so it never sees you. Calls run on Daily and are never recorded. Emails are sent through Gmail, and the website runs on Vercel. Song titles and covers load from Spotify, which sees your internet address when they do. Your date check-in and the friend you pick stay on your phone.</p>
      <h2>How long</h2>
      <p>Quiz answers and matches are deleted by April 12, 2027. You can delete your account at any time in the app or <a href="/delete-account">here</a>. Copies in backups last until the backups expire. If an account is banned, we keep a scrambled code of its email so it cannot come back.</p>
      <h2>Contact</h2>
      <p>[SUPPORT EMAIL]</p>
      <p>Hello Tiger is an independent student project. It is not affiliated with, endorsed by, or operated by Dalhousie University.</p>
    </main>
  );
}
