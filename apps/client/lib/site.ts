// Where the Windows installer and Android APK are published (public GitHub repo).
export const RELEASES_REPO = 'raihanuIR/Eventora-Releases';

// Edit these to match your real organisation.
export const SITE = {
  name: 'Eventora',
  tagline: 'Live events. Your exact seat.',
  location: 'BUBT Rupnagar Campus, Mirpur-2, Dhaka',
  supportEmail: 'support@eventora.example',
  supportHours: 'Sun–Thu, 9:00 AM – 5:00 PM',
};

export const TEAM = [
  { name: 'Raihanul Islam', role: 'Team member' },
  { name: 'Oli Mahmud', role: 'Team member' },
  { name: 'Sarjil Ahmed', role: 'Team member' },
  { name: 'Sadia Afrin Mou', role: 'Team member' },
  { name: 'Tanvin Rahamun', role: 'Team member' },
];

export const FAQ: { q: string; a: string }[] = [
  { q: 'How long are my seats held?', a: 'Once you continue to checkout, your seats are held for 10 minutes. If payment is not completed in that time, they are released automatically so others can book them.' },
  { q: 'Can two people book the same seat?', a: 'No. Seats are locked the moment someone starts checkout, and the seat map updates live for everyone. A seat you see as available can still be taken by someone a second before you, in which case you will be asked to choose again.' },
  { q: 'How do I get my tickets?', a: 'After payment you land on a confirmation page with your QR tickets, we email you a booking confirmation, and your tickets stay available under Account > My tickets.' },
  { q: 'How do I enter the event?', a: 'Show the QR code on your phone at the entrance. Staff scan it, and each code works once, so please do not share screenshots.' },
  { q: 'Is my card information safe?', a: 'Yes. Payments happen on our payment partner\'s secure page. Eventora never sees or stores your card details.' },
  { q: 'Can I cancel or get a refund?', a: 'You can release a seat hold at any time before paying. Refunds for paid tickets are handled by the event organiser, so please contact them or our support team.' },
  { q: 'How many seats can I book at once?', a: 'Up to 8 seats per order.' },
  { q: 'I want to host an event. How?', a: 'Create an account and ask an administrator to upgrade it to an organiser account. Organisers can create venues with seat layouts, set prices per seat type, publish events and track sales.' },
];
