import { startOfDayInTz, todayInTz } from "./time";

export type DemoEmail = { from: string; subject: string; snippet: string; at: Date; unread: boolean; primary: boolean };
export type DemoEvent = { title: string; start: Date; end: Date; attendees: number; link: string | null };

const at = (tz: string, dayOffset: number, h: number, m: number) => {
  const today = todayInTz(tz);
  const [y, mo, d] = today.split("-").map(Number);
  const day = new Date(Date.UTC(y, mo - 1, d + dayOffset)).toISOString().slice(0, 10);
  return new Date(startOfDayInTz(day, tz).getTime() + (h * 60 + m) * 60000);
};

/** Sample inbox and calendar, relative to "today" in the user's time zone. */
export function demoEmails(tz: string): DemoEmail[] {
  return [
    { from: "Aziz Karimov <aziz@sogdtrade.tj>", subject: "Re: Price list for 200 units", snippet: "Thanks, can you hold this price until Friday?", at: at(tz, 0, 8, 12), unread: true, primary: true },
    { from: "Nilufar (Design Lab) <hello@designlab.co>", subject: "Logo drafts v2", snippet: "Attached are three new directions for the logo.", at: at(tz, 0, 9, 3), unread: true, primary: true },
    { from: "Stripe <receipts@stripe.com>", subject: "Your receipt from Figma", snippet: "Amount paid $15.00", at: at(tz, 0, 9, 40), unread: false, primary: false },
    { from: "Farrukh Saidov <farrukh@gmail.com>", subject: "Meeting tomorrow?", snippet: "Are we still on for 11:00? I can come to the office.", at: at(tz, 0, 10, 15), unread: true, primary: true },
    { from: "LinkedIn <notifications@linkedin.com>", subject: "You appeared in 14 searches", snippet: "See who's looking at your profile.", at: at(tz, 0, 11, 2), unread: false, primary: false },
    { from: "Madina Rahimova <madina@silkroad.tj>", subject: "Invoice #1042", snippet: "Please find the invoice for November attached.", at: at(tz, 0, 12, 30), unread: false, primary: true },
    { from: "Google Ads <ads-noreply@google.com>", subject: "Your weekly performance", snippet: "Clicks up 18% compared with last week.", at: at(tz, 0, 13, 5), unread: true, primary: false },
    { from: "Bobur Tursunov <bobur@hotmail.com>", subject: "Wholesale enquiry", snippet: "Hello, I'd like to order 50 boxes for my shop in Khujand.", at: at(tz, 0, 14, 48), unread: true, primary: true },
    { from: "Kamola <kamola@agency.uz>", subject: "Contract signed", snippet: "Signed copy attached. Looking forward to working together!", at: at(tz, -1, 16, 20), unread: false, primary: true },
    { from: "Notion <team@makenotion.com>", subject: "What's new in December", snippet: "Calendar sync, new AI features and more.", at: at(tz, -1, 18, 0), unread: false, primary: false },
  ];
}

export function demoEvents(tz: string): DemoEvent[] {
  return [
    { title: "Discovery call: Aziz Karimov (Sogd Trade)", start: at(tz, 0, 10, 0), end: at(tz, 0, 10, 30), attendees: 2, link: "https://meet.google.com/abc-defg-hij" },
    { title: "Team stand-up", start: at(tz, 0, 12, 0), end: at(tz, 0, 12, 15), attendees: 5, link: "https://meet.google.com/xyz-stnd-up" },
    { title: "Sales call: Bobur Tursunov, wholesale", start: at(tz, 0, 15, 30), end: at(tz, 0, 16, 0), attendees: 2, link: "https://zoom.us/j/123456789" },
    { title: "Gym", start: at(tz, 0, 19, 0), end: at(tz, 0, 20, 0), attendees: 0, link: null },
    { title: "Meeting with Farrukh at the office", start: at(tz, 1, 11, 0), end: at(tz, 1, 12, 0), attendees: 2, link: null },
    { title: "Demo call: Silk Road Logistics", start: at(tz, 1, 14, 0), end: at(tz, 1, 14, 45), attendees: 3, link: "https://meet.google.com/slr-demo-001" },
  ];
}
