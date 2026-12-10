// The template library: more ready-made emails by industry and purpose, on top of the core set in templates.js.
// No remote images: every template renders offline. Colours vary on purpose so there is a starting point for any brand.

const foot = (extra = {}) => ({
    type: 'footer',
    data: { company_name: '{{company.name}}', address: '{{company.address}}', unsubscribe_url: '{{unsubscribe_url}}', preferences_url: '{{preferences_url}}', ...extra },
});
const head = (tagline, bg_color, text_color) => ({ type: 'header', data: { brand_name: '{{company.name}}', tagline, ...(bg_color ? { bg_color, text_color } : {}) } });
const hero = (badge, title, subtitle, button_text, button_url, bg_color, button_style = 'light', text_color = '#ffffff') => ({
    type: 'hero', data: { badge, title, subtitle, button_text, button_url, bg_color, text_color, button_style },
});
const text = (content, align = 'left') => ({ type: 'body_text', data: { content, align } });
const button = (label, url, style = 'primary', extra = {}) => ({ type: 'button', data: { text: label, url, style, align: 'center', ...extra } });
const hi = '{{contact.first_name | default: "there"}}';

const make = (id, name, category, description, colors, subject, preview_text, slots) => ({
    id, name, category, description, colors, document: { subject, preview_text, slots },
});

export const LIBRARY_CATEGORIES = ['E-commerce', 'SaaS', 'Education', 'Food & drink', 'Travel', 'Real estate', 'Health', 'Non-profit', 'Seasonal', 'Internal'];

export const LIBRARY = [
    // E-commerce
    make('new-arrivals', 'New arrivals', 'E-commerce', 'Show this week\'s new products in a three-up grid.', ['#111827', '#f59e0b', '#fffbeb'],
        'Just landed: this week\'s new arrivals', 'Fresh picks, picked for you, {{contact.first_name | default: "friend"}}.', [
            head('New in', '#111827', '#ffffff'),
            hero('Just landed', 'New season, new favourites', 'Twelve new pieces, made in small batches. When they are gone, they are gone.', 'Shop new arrivals', 'https://example.com/new', '#111827', 'light'),
            { type: 'three_column', data: { heading: 'Editor\'s picks', columns: [
                { title: 'Merino crew', description: 'Soft, warm, machine washable. $68', button_text: 'Shop', button_url: 'https://example.com/p/1' },
                { title: 'Canvas tote', description: 'Heavy cotton with an inside pocket. $32', button_text: 'Shop', button_url: 'https://example.com/p/2' },
                { title: 'Linen shirt', description: 'Breathable and relaxed. $54', button_text: 'Shop', button_url: 'https://example.com/p/3' },
            ] } },
            button('See all new arrivals', 'https://example.com/new', 'dark'),
            foot(),
        ]),
    make('cart-reminder', 'Cart reminder (personalized)', 'E-commerce', 'Lists each item in the contact\'s cart, with a perk only Pro members see. Try "Preview as".', ['#1c1917', '#ea580c', '#fff7ed'],
        '{{contact.first_name | "Hey"}}, your cart is waiting', 'You left {{cart.total | "a few"}} good things behind.', [
            head('Your cart', '#1c1917', '#ffffff'),
            text(`<h2>Still thinking it over, ${hi}?</h2><p>We saved your cart. Here is what is in it:</p>`),
            { type: 'body_text', data: { content: '<p><strong>{{loop.number}}. {{item.name}}</strong><br>Qty {{item.qty}} · {{item.price}}</p>', align: 'left', padding_top: 4, padding_bottom: 4 }, repeat: { each: 'cart.items', as: 'item' } },
            { ...text('<p><strong>Total: {{cart.total}}</strong></p>'), visibility: { field: 'cart.items', operator: 'is_not_empty' } },
            { ...text('<p>⭐ As a Pro member, shipping on this order is free.</p>'), visibility: { field: 'contact.plan', operator: 'equals', value: 'pro' } },
            { ...text('<p>You have <strong>{{contact.points}} points</strong>: enough for 10% off at checkout.</p>'), visibility: { field: 'contact.points', operator: 'greater_than', value: '500' } },
            button('Finish checking out', 'https://example.com/cart', 'primary', { bg_color: '#ea580c' }),
            foot(),
        ]),
    make('back-in-stock', 'Back in stock', 'E-commerce', 'Tell a waiting customer that their item is available again.', ['#ffffff', '#0f766e', '#f0fdfa'],
        'It\'s back: {{product.name}} is in stock', 'Quantities are limited. Grab yours before it sells out again.', [
            head('Back in stock'),
            text(`<h2>Good news, ${hi}!</h2><p>The <strong>{{product.name}}</strong> you asked about is back in stock. Last time it sold out in two days.</p>`),
            button('Get it now', '{{product.url}}', 'success', { bg_color: '#0f766e' }),
            text('<p><small>You are getting this because you asked to be told when this item returned.</small></p>', 'center'),
            foot(),
        ]),
    make('shipping-update', 'Shipping update', 'E-commerce', 'Order shipped, with tracking and delivery estimate.', ['#ffffff', '#2563eb', '#eff6ff'],
        'Your order {{order.number}} is on its way 🚚', 'Track it any time. Expected delivery: {{order.eta}}.', [
            head('Shipping update'),
            text(`<h2>Your order has shipped</h2><p>Hi ${hi}, your package left our warehouse today. Expected delivery: <strong>{{order.eta}}</strong>.</p>`),
            { type: 'stat_box', data: { heading: 'Order {{order.number}}', stats: [{ value: 'Shipped', label: 'Status' }, { value: '{{order.carrier}}', label: 'Carrier' }, { value: '{{order.eta}}', label: 'Arrives' }] } },
            button('Track my package', '{{order.tracking_url}}', 'primary', { bg_color: '#2563eb' }),
            foot(),
        ]),
    make('review-request', 'Review request', 'E-commerce', 'Ask for a product review a week after delivery.', ['#ffffff', '#ca8a04', '#fefce8'],
        'How is your {{product.name}}?', 'Your review helps other shoppers. It takes 30 seconds.', [
            head(''),
            text(`<h2>How are you liking it, ${hi}?</h2><p>Your <strong>{{product.name}}</strong> arrived a week ago. Tell other shoppers what you think.</p>`, 'center'),
            { type: 'rating_bar', data: { question: 'Rate your {{product.name}}', scale_type: '5', base_url: 'https://example.com/review?stars=', low_label: 'Poor', high_label: 'Love it' } },
            foot(),
        ]),
    make('vip-early-access', 'VIP early access', 'E-commerce', 'Give your best customers a head start on a sale.', ['#1c1917', '#d4af37', '#faf7ef'],
        'VIP only: early access starts now', 'Your private link is inside. Everyone else waits 24 hours.', [
            head('Members', '#1c1917', '#d4af37'),
            hero('VIP early access', 'You shop first', 'Our biggest sale opens to everyone tomorrow. As a VIP, you get in today.', 'Enter the sale', 'https://example.com/vip', '#1c1917', 'light', '#f5e7b8'),
            { type: 'countdown_timer', data: { badge: 'Private window', heading: 'Early access closes in', deadline_text: 'Tomorrow, 9:00', subtext: 'Then the sale opens to everyone.', button_text: 'Shop now', button_url: 'https://example.com/vip' } },
            foot(),
        ]),

    // SaaS
    make('trial-ending', 'Trial ending', 'SaaS', 'Three days left: show value and the plans.', ['#0f172a', '#6366f1', '#eef2ff'],
        'Your trial ends in 3 days', 'Keep everything you built. Plans start at $9 a month.', [
            head('Your trial'),
            text(`<h2>3 days left, ${hi}</h2><p>In two weeks you sent <strong>{{usage.emails}}</strong> emails and built <strong>{{usage.templates}}</strong> templates. Pick a plan to keep them.</p>`),
            { type: 'pricing_grid', data: { heading: 'Choose your plan', tiers: [
                { name: 'Starter', price: '$9', frequency: '/month', features: '1,000 contacts\nAll templates\nEmail support', button_text: 'Choose Starter', button_url: 'https://example.com/billing?plan=starter' },
                { name: 'Growth', price: '$29', frequency: '/month', features: '10,000 contacts\nAutomations\nPriority support', button_text: 'Choose Growth', button_url: 'https://example.com/billing?plan=growth', is_popular: true },
            ] } },
            foot(),
        ]),
    make('feature-announcement', 'Feature announcement', 'SaaS', 'Announce one new feature with a short how-to.', ['#0b1120', '#22d3ee', '#ecfeff'],
        'New: {{feature.name}} is here', 'The feature you asked for most. Here is how to use it.', [
            head('Product update', '#0b1120', '#ffffff'),
            hero('New feature', 'Meet {{feature.name}}', 'The most requested feature of the year, available today on every plan.', 'Try it now', 'https://example.com/app', '#0b1120', 'light'),
            { type: 'features', data: { heading: 'How it works', items: [
                { icon: '1️⃣', title: 'Open any project', text: 'Find the new button in the top bar.' },
                { icon: '2️⃣', title: 'Pick your settings', text: 'Sensible defaults, change what you need.' },
                { icon: '3️⃣', title: 'Done', text: 'Changes apply instantly for your whole team.' },
            ] } },
            foot(),
        ]),
    make('usage-report', 'Monthly usage report', 'SaaS', 'Numbers for the month, with what changed.', ['#ffffff', '#16a34a', '#f0fdf4'],
        'Your {{report.month}} in numbers', 'Opens up {{report.open_change}}. Here is the full picture.', [
            head('Monthly report'),
            { type: 'stat_box', data: { heading: '{{report.month}} at a glance', stats: [
                { value: '{{report.sent}}', label: 'Emails sent', change: '+12%' },
                { value: '{{report.open_rate}}', label: 'Open rate', change: '+3.1 pts' },
                { value: '{{report.clicks}}', label: 'Clicks', change: '+8%' },
            ] } },
            text('<p>Your best email this month was <strong>{{report.top_subject}}</strong>. Subject lines under 45 characters did 18% better.</p>'),
            button('Open the full report', 'https://example.com/reports', 'success'),
            foot(),
        ]),
    make('security-alert', 'New sign-in alert', 'SaaS', 'Security notice for a sign-in from a new device.', ['#ffffff', '#dc2626', '#fef2f2'],
        'New sign-in to your {{company.name}} account', 'Was this you? If not, secure your account now.', [
            head('Security'),
            text(`<h2>New sign-in detected</h2><p>Hi ${hi}, we noticed a sign-in to your account.</p>`),
            { type: 'data_table', data: { headers: ['Detail', 'Value'], rows: [{ cells: ['Device', '{{signin.device}}'] }, { cells: ['Location', '{{signin.location}}'] }, { cells: ['Time', '{{signin.time}}'] }] } },
            text('<p>If this was you, there is nothing to do. If not, change your password now.</p>'),
            button('Secure my account', '{{security_url}}', 'danger'),
            foot(),
        ]),

    // Education
    make('course-welcome', 'Course welcome', 'Education', 'Welcome a student and outline the first week.', ['#1e3a8a', '#f97316', '#fff7ed'],
        'Welcome to {{course.name}}, {{contact.first_name | default: "there"}}!', 'Your first lesson is ready. Here is the plan for week one.', [
            head('Learning', '#1e3a8a', '#ffffff'),
            hero('Enrolled', 'Welcome to {{course.name}}', 'Twenty minutes a day is enough. Your first lesson is waiting.', 'Start lesson 1', '{{course.url}}', '#1e3a8a', 'light'),
            { type: 'accordion', data: { heading: 'Your first week', items: [
                { question: 'Day 1 – Getting set up', answer: 'Install the tools and meet your study group.' },
                { question: 'Day 3 – First project', answer: 'Build something small and share it.' },
                { question: 'Day 5 – Live Q&A', answer: 'Bring your questions to the instructor session.' },
            ] } },
            foot(),
        ]),
    make('class-reminder', 'Class reminder', 'Education', 'Remind students about tomorrow\'s live class.', ['#ffffff', '#7c3aed', '#f5f3ff'],
        'Tomorrow: {{class.title}} at {{class.time}}', 'Join link and what to prepare inside.', [
            head('Class reminder'),
            { type: 'event', data: { title: '{{class.title}}', date: '{{class.date}}', time: '{{class.time}}', location: 'Online', description: 'Please watch lesson 4 before class. Bring one question.', button_text: 'Join class', button_url: '{{class.url}}' } },
            foot(),
        ]),
    make('certificate', 'Certificate earned', 'Education', 'Congratulate a student who finished a course.', ['#14532d', '#eab308', '#fefce8'],
        '🎓 You did it, {{contact.first_name | default: "graduate"}}!', 'Your certificate for {{course.name}} is ready to download.', [
            head(''),
            hero('Course complete', 'Congratulations!', 'You finished {{course.name}}. Your certificate is ready to download and share.', 'Get my certificate', '{{certificate.url}}', '#14532d', 'light'),
            { type: 'social_links', data: { links: [{ network: 'linkedin', url: 'https://linkedin.com' }, { network: 'x', url: 'https://x.com' }] } },
            foot(),
        ]),

    // Food & drink
    make('restaurant-menu', 'New menu', 'Food & drink', 'Present a seasonal menu and a booking button.', ['#3f1d0b', '#ea580c', '#fff7ed'],
        'Our autumn menu is here 🍂', 'Five new dishes, one new dessert. Book your table.', [
            head('Kitchen notes', '#3f1d0b', '#fed7aa'),
            hero('Autumn menu', 'Slow-cooked and seasonal', 'Five new dishes from local farms, served from Friday.', 'Book a table', 'https://example.com/book', '#3f1d0b', 'light'),
            { type: 'data_table', data: { heading: 'New this season', headers: ['Dish', 'Price'], rows: [{ cells: ['Pumpkin soup, sage butter', '$9'] }, { cells: ['Braised short rib', '$26'] }, { cells: ['Apple tarte tatin', '$8'] }] } },
            foot(),
        ]),
    make('reservation-confirmed', 'Reservation confirmed', 'Food & drink', 'Confirm a table booking with details.', ['#ffffff', '#b45309', '#fffbeb'],
        'Table for {{booking.guests}} confirmed', '{{booking.date}} at {{booking.time}}. See you soon!', [
            head('Reservation'),
            { type: 'event', data: { title: 'Your table is booked', date: '{{booking.date}}', time: '{{booking.time}}', location: '{{company.address}}', description: 'Party of {{booking.guests}}. Please arrive 5 minutes early.', button_text: 'Manage booking', button_url: '{{booking.url}}' } },
            foot(),
        ]),

    // Travel
    make('trip-itinerary', 'Trip itinerary', 'Travel', 'Booking confirmation with flight and hotel details.', ['#075985', '#38bdf8', '#f0f9ff'],
        'Your trip to {{trip.destination}} is booked ✈️', 'Flights, hotel and check-in times, all in one place.', [
            head('Itinerary', '#075985', '#ffffff'),
            text(`<h2>Pack your bags, ${hi}!</h2><p>Everything for your trip to <strong>{{trip.destination}}</strong> is confirmed.</p>`),
            { type: 'data_table', data: { headers: ['', 'Details'], rows: [{ cells: ['Flight out', '{{trip.outbound}}'] }, { cells: ['Hotel', '{{trip.hotel}}'] }, { cells: ['Flight back', '{{trip.return}}'] }] } },
            button('View my trip', '{{trip.url}}', 'primary', { bg_color: '#075985' }),
            foot(),
        ]),
    make('travel-deals', 'Travel deals', 'Travel', 'Weekly destination deals with a countdown.', ['#0c4a6e', '#f43f5e', '#fff1f2'],
        'Weekend escapes from $99', 'Three destinations, prices end Sunday.', [
            head('Deals'),
            hero('This week only', 'Weekend escapes from $99', 'Hand-picked stays two hours or less from you.', 'See the deals', 'https://example.com/deals', '#0c4a6e', 'light'),
            { type: 'three_column', data: { columns: [
                { title: 'Da Lat', description: '2 nights from $99', button_text: 'View', button_url: 'https://example.com/d/1' },
                { title: 'Hoi An', description: '2 nights from $129', button_text: 'View', button_url: 'https://example.com/d/2' },
                { title: 'Phu Quoc', description: '3 nights from $179', button_text: 'View', button_url: 'https://example.com/d/3' },
            ] } },
            { type: 'countdown_timer', data: { heading: 'Prices end in', deadline_text: 'Sunday, midnight', button_text: 'Book now', button_url: 'https://example.com/deals' } },
            foot(),
        ]),

    // Real estate
    make('open-house', 'Open house', 'Real estate', 'Invite buyers to view a property.', ['#1f2937', '#10b981', '#ecfdf5'],
        'Open house this Saturday: {{listing.address}}', '3 bed, 2 bath, garden. Drop in from 10:00 to 14:00.', [
            head('Listings'),
            hero('Open house', '{{listing.address}}', '3 bedrooms · 2 bathrooms · 120 m² · garden', 'See photos', '{{listing.url}}', '#1f2937', 'light'),
            { type: 'event', data: { title: 'Open house', date: 'Saturday', time: '10:00 – 14:00', location: '{{listing.address}}', description: 'No appointment needed.', button_text: 'Add to calendar', button_url: '{{listing.calendar_url}}' } },
            foot(),
        ]),
    make('price-drop', 'Price drop', 'Real estate', 'Tell saved-search buyers a listing got cheaper.', ['#ffffff', '#059669', '#ecfdf5'],
        'Price drop on a home you saved', '{{listing.address}} is now {{listing.price}}.', [
            head('Saved search'),
            { type: 'stat_box', data: { heading: '{{listing.address}}', stats: [{ value: '{{listing.price}}', label: 'New price', change: '−{{listing.drop}}' }, { value: '{{listing.beds}}', label: 'Bedrooms' }] } },
            button('View listing', '{{listing.url}}', 'success'),
            foot(),
        ]),

    // Health
    make('appointment-reminder', 'Appointment reminder', 'Health', 'Remind a patient of an appointment with prep notes.', ['#ffffff', '#0891b2', '#ecfeff'],
        'Reminder: your appointment on {{appointment.date}}', '{{appointment.time}} with {{appointment.doctor}}. Reply to reschedule.', [
            head('Appointments'),
            { type: 'event', data: { title: 'Appointment with {{appointment.doctor}}', date: '{{appointment.date}}', time: '{{appointment.time}}', location: '{{company.address}}', description: 'Please bring your ID and insurance card. Arrive 10 minutes early.', button_text: 'Confirm or reschedule', button_url: '{{appointment.url}}' } },
            foot(),
        ]),
    make('wellness-tips', 'Wellness tips', 'Health', 'A calm monthly newsletter with three tips.', ['#f0fdf4', '#15803d', '#ffffff'],
        'Three small habits for a better week', 'Two minutes each. No equipment needed.', [
            head('Wellness', '#f0fdf4', '#14532d'),
            { type: 'features', data: { heading: 'This month\'s habits', items: [
                { icon: '💧', title: 'Water first', text: 'A glass of water before your morning coffee.' },
                { icon: '🚶', title: 'Walk after lunch', text: 'Ten minutes helps digestion and focus.' },
                { icon: '😴', title: 'Screens off at 10', text: 'Better sleep starts an hour before bed.' },
            ] } },
            foot(),
        ]),

    // Non-profit
    make('donation-thanks', 'Donation thank-you', 'Non-profit', 'Thank a donor and show the impact.', ['#7f1d1d', '#f87171', '#fef2f2'],
        'Thank you, {{contact.first_name | default: "friend"}} ❤️', 'Here is what your gift of {{donation.amount}} makes possible.', [
            head('', '#7f1d1d', '#ffffff'),
            hero('Thank you', 'Your gift is already at work', 'Your donation of {{donation.amount}} reaches families this month.', 'See your impact', 'https://example.com/impact', '#7f1d1d', 'light'),
            { type: 'stat_box', data: { heading: 'This year, together', stats: [{ value: '12,400', label: 'Meals served' }, { value: '860', label: 'Families helped' }, { value: '94%', label: 'Goes to programs' }] } },
            foot({ notice: 'Your receipt for tax purposes is attached.' }),
        ]),
    make('volunteer-call', 'Call for volunteers', 'Non-profit', 'Recruit volunteers for an upcoming event.', ['#ffffff', '#ea580c', '#fff7ed'],
        'We need you this Saturday', '20 volunteers, 3 hours, a lot of smiles.', [
            head('Volunteer'),
            text(`<h2>Can you give 3 hours, ${hi}?</h2><p>We are packing 2,000 food boxes this Saturday and need 20 more hands.</p>`),
            { type: 'event', data: { title: 'Food box packing day', date: 'Saturday', time: '09:00 – 12:00', location: '{{company.address}}', button_text: 'Sign me up', button_url: 'https://example.com/volunteer' } },
            foot(),
        ]),

    // Seasonal
    make('holiday-greetings', 'Holiday greetings', 'Seasonal', 'A warm end-of-year message with an offer.', ['#14532d', '#dc2626', '#fef2f2'],
        'Happy holidays from all of us 🎄', 'A small thank-you gift is inside.', [
            head('', '#14532d', '#ffffff'),
            hero('Season\'s greetings', 'Thank you for this year', 'From all of us at {{company.name}}: rest well and see you in the new year.', 'Open your gift', 'https://example.com/gift', '#14532d', 'light'),
            { type: 'coupon_code', data: { headline: 'A gift from us', discount_badge: '15% OFF', code: 'HOLIDAY15', expires_at: 'Until 31 December' } },
            foot(),
        ]),
    make('lunar-new-year', 'Lunar New Year', 'Seasonal', 'Tết greetings with a lucky-money style offer.', ['#991b1b', '#facc15', '#fffbeb'],
        'Chúc mừng năm mới! 🧧', 'A lucky red envelope from us to you.', [
            head('', '#991b1b', '#facc15'),
            hero('Tết 2027', 'Wishing you luck and joy', 'A lucky red envelope is waiting for you this New Year.', 'Open my envelope', 'https://example.com/tet', '#991b1b', 'light', '#fde68a'),
            { type: 'coupon_code', data: { headline: 'Lucky money', discount_badge: '88K', code: 'TET2027', expires_at: 'Until the 15th day of the new year', card_background: '#fffbeb', border_color: '#facc15' } },
            foot(),
        ]),

    // Internal
    make('team-update', 'Team update', 'Internal', 'Weekly internal update: wins, numbers and next steps.', ['#ffffff', '#475569', '#f8fafc'],
        'Team update: week {{week.number}}', 'Wins, numbers and what is next.', [
            head('Internal'),
            { type: 'stat_box', data: { heading: 'This week', stats: [{ value: '{{week.signups}}', label: 'Sign-ups' }, { value: '{{week.shipped}}', label: 'Things shipped' }, { value: '{{week.nps}}', label: 'NPS' }] } },
            { type: 'two_column', data: { left_title: 'Wins', left_body: '<ul><li>Launched the new onboarding</li><li>Closed 3 enterprise deals</li></ul>', right_title: 'Next week', right_body: '<ul><li>Pricing page update</li><li>Team offsite planning</li></ul>' } },
            foot({ unsubscribe_url: '' }),
        ]),
];
