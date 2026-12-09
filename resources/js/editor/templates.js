// Ready-made emails for the Templates tab: each one is a complete document (subject, preview text and slots) that uses
// only built-in blocks, so it renders on any server. Merge tags such as {{contact.first_name}} are kept as written.

const footer = {
    type: 'footer',
    data: {
        company_name: '{{company.name}}',
        address: '{{company.address}}',
        unsubscribe_url: '{{unsubscribe_url}}',
        preferences_url: '{{preferences_url}}',
    },
};

export const TEMPLATE_CATEGORIES = ['Onboarding', 'Newsletter', 'Promotion', 'Lifecycle', 'Events'];

export const TEMPLATES = [
    {
        id: 'welcome',
        name: 'Welcome',
        category: 'Onboarding',
        description: 'Greet new sign-ups and point them to the first step.',
        colors: ['#13210d', '#4f8a2a', '#f4f8f0'],
        document: {
            subject: 'Welcome to {{company.name}}, {{contact.first_name | default: "there"}} 👋',
            preview_text: 'Your account is ready. Here are three things to try first.',
            slots: [
                { type: 'header', data: { brand_name: '{{company.name}}', tagline: 'Getting started' } },
                { type: 'hero', data: { badge: 'Welcome aboard', title: 'Hi {{contact.first_name | default: "there"}}, you are in.', subtitle: 'Your workspace is ready. It takes about five minutes to send your first campaign.', button_text: 'Open your dashboard', button_url: 'https://example.com/app', bg_color: '#13210d', text_color: '#ffffff', button_style: 'success' } },
                { type: 'features', data: { heading: 'Three things to try first', items: [
                    { icon: '🎨', title: 'Pick a template', text: 'Start from a ready-made email and make it yours.' },
                    { icon: '👥', title: 'Import your contacts', text: 'Upload a CSV or connect your CRM.' },
                    { icon: '🚀', title: 'Send a test', text: 'Check it on your phone before it goes out.' },
                ] } },
                { type: 'button', data: { text: 'Take the 2-minute tour', url: 'https://example.com/tour', style: 'outline', align: 'center' } },
                { type: 'body_text', data: { content: '<p>Questions? Just reply to this email. A real person reads every message.</p><p>— The {{company.name}} team</p>', align: 'left' } },
                footer,
            ],
        },
    },
    {
        id: 'newsletter',
        name: 'Monthly newsletter',
        category: 'Newsletter',
        description: 'A lead story, product news and numbers worth sharing.',
        colors: ['#ffffff', '#1f2937', '#4f8a2a'],
        document: {
            subject: 'What’s new in {{date.month}}: 3 updates you’ll actually use',
            preview_text: 'Faster editor, smarter audits and a new template gallery.',
            slots: [
                { type: 'header', data: { brand_name: '{{company.name}}', tagline: 'Monthly update', show_date: true, web_view_url: '{{web_view_url}}' } },
                { type: 'image_banner', data: { image_url: 'https://placehold.co/1200x500/13210d/89c55a?text=This+month', alt_text: 'This month at {{company.name}}', link_url: 'https://example.com/blog', border_radius: '8px' } },
                { type: 'body_text', data: { content: '<h2>The editor got a lot faster</h2><p>Hi {{contact.first_name | default: "there"}}, this month we rebuilt the preview so changes show up as you type, even in long emails.</p>' } },
                { type: 'two_column', data: { left_title: 'Smarter audits', left_body: 'Every email now gets a deliverability score before it goes out.', left_button_text: 'Read more', left_button_url: 'https://example.com/audits', right_title: 'Template gallery', right_body: 'Seven ready-made emails for the moments that matter.', right_button_text: 'Browse', right_button_url: 'https://example.com/templates' } },
                { type: 'stat_box', data: { heading: 'By the numbers', stats: [
                    { value: '2.4×', label: 'faster preview', change: '' },
                    { value: '31', label: 'blocks', change: '+4' },
                ] } },
                { type: 'social_links', data: { links: [
                    { network: 'LinkedIn', url: 'https://linkedin.com' },
                    { network: 'YouTube', url: 'https://youtube.com' },
                    { network: 'Website', url: 'https://example.com' },
                ], align: 'center' } },
                footer,
            ],
        },
    },
    {
        id: 'launch',
        name: 'Product launch',
        category: 'Promotion',
        description: 'Announce something new with a hero, benefits and one clear call to action.',
        colors: ['#0f172a', '#89c55a', '#ffffff'],
        document: {
            subject: 'Introducing {{product.name}} — built for teams like yours',
            preview_text: 'Available today. See what it can do in 60 seconds.',
            slots: [
                { type: 'header', data: { brand_name: '{{company.name}}' } },
                { type: 'hero', data: { badge: 'New', title: 'Meet {{product.name}}', subtitle: 'Everything you asked for, in one place. Available today for every plan.', button_text: 'See it in action', button_url: 'https://example.com/launch', bg_color: '#0f172a', text_color: '#ffffff', button_style: 'success', hero_image: 'https://placehold.co/1100x600/0f172a/89c55a?text=Product' } },
                { type: 'features', data: { heading: 'Why teams switch', items: [
                    { icon: '⚡', title: 'Set up in minutes', text: 'No code and no migration project.' },
                    { icon: '🔒', title: 'Secure by default', text: 'SSO, audit logs and role-based access.' },
                    { icon: '📈', title: 'Results you can measure', text: 'Built-in reports for every campaign.' },
                ] } },
                { type: 'testimonial', data: { quote: 'We moved our whole team over in an afternoon. Nobody wants to go back.', author: 'Linh Tran', role: 'Head of Growth', company: 'Northwind', rating: '5' } },
                { type: 'button', data: { text: 'Start free trial', url: 'https://example.com/signup', style: 'primary', align: 'center' } },
                footer,
            ],
        },
    },
    {
        id: 'flash-sale',
        name: 'Flash sale',
        category: 'Promotion',
        description: 'Coupon, countdown and best sellers to drive urgent purchases.',
        colors: ['#7f1d1d', '#f59e0b', '#fff7ed'],
        document: {
            subject: '⏰ 48 hours only: {{offer.discount | default: "30%"}} off everything',
            preview_text: 'Your code is inside. Ends Sunday at midnight.',
            slots: [
                { type: 'header', data: { brand_name: '{{company.name}}', tagline: 'Members only' } },
                { type: 'countdown_timer', data: { badge: 'Flash sale', heading: '30% off everything', deadline_text: 'Ends Sunday at 23:59', subtext: 'No minimum spend. Free shipping over $50.', button_text: 'Shop the sale', button_url: 'https://example.com/sale' } },
                { type: 'coupon_code', data: { headline: 'Your personal code', discount_badge: '30% OFF', code: 'FLASH30', expires_at: 'Sunday 23:59', description: 'Apply at checkout. One use per customer.', button_text: 'Use my code', button_url: 'https://example.com/sale?code=FLASH30' } },
                { type: 'product_catalog', data: { section_title: 'Best sellers', section_subtitle: 'Going fast — grab yours before they are gone.', columns: '2', show_badges: true, products: [
                    { title: 'Everyday Tote', price: '$42', compare_at_price: '$60', savings_badge: '-30%', stock_badge: 'Low stock', image_url: 'https://placehold.co/600x600/fff7ed/7f1d1d?text=Tote', button_text: 'Buy now', button_url: 'https://example.com/p/tote', description: 'Water-resistant canvas.' },
                    { title: 'Desk Lamp', price: '$56', compare_at_price: '$80', savings_badge: '-30%', stock_badge: '', image_url: 'https://placehold.co/600x600/fff7ed/7f1d1d?text=Lamp', button_text: 'Buy now', button_url: 'https://example.com/p/lamp', description: 'Warm, dimmable light.' },
                ] } },
                footer,
            ],
        },
    },
    {
        id: 'abandoned-cart',
        name: 'Abandoned cart',
        category: 'Lifecycle',
        description: 'Remind shoppers what they left behind, with a gentle nudge.',
        colors: ['#ffffff', '#111827', '#4f8a2a'],
        document: {
            subject: '{{contact.first_name | default: "Hey"}}, you left something behind',
            preview_text: 'Your cart is saved — and it is still in stock.',
            slots: [
                { type: 'header', data: { brand_name: '{{company.name}}' } },
                { type: 'body_text', data: { content: '<h2>Still thinking it over?</h2><p>We saved your cart so you can pick up right where you left off.</p>', align: 'center' } },
                { type: 'product_catalog', data: { section_title: 'In your cart', columns: '1', show_badges: false, products: [
                    { title: '{{cart.item_name | default: "Your item"}}', price: '{{cart.item_price}}', compare_at_price: '', savings_badge: '', stock_badge: 'In stock', image_url: 'https://placehold.co/600x400/f3f4f6/111827?text=Item', button_text: 'Return to cart', button_url: '{{cart.url}}', description: '' },
                ] } },
                { type: 'button', data: { text: 'Complete my order', url: '{{cart.url}}', style: 'primary', align: 'center' } },
                { type: 'accordion', data: { heading: 'Good to know', items: [
                    { title: 'Free returns', content: '30 days, no questions asked.' },
                    { title: 'Secure checkout', content: 'Pay with card, Apple Pay or Google Pay.' },
                ] } },
                footer,
            ],
        },
    },
    {
        id: 'event',
        name: 'Event invitation',
        category: 'Events',
        description: 'Invite people to a webinar or meetup, with date, place and RSVP.',
        colors: ['#1e1b4b', '#89c55a', '#eef2ff'],
        document: {
            subject: 'You’re invited: {{event.name | default: "Live product walkthrough"}}',
            preview_text: 'Save your seat — spots are limited.',
            slots: [
                { type: 'header', data: { brand_name: '{{company.name}}', tagline: 'Events' } },
                { type: 'hero', data: { badge: 'Live webinar', title: 'Build better emails, live', subtitle: 'A 45-minute walkthrough with Q&A. Bring your hardest email.', button_text: 'Save my seat', button_url: 'https://example.com/rsvp', bg_color: '#1e1b4b', text_color: '#ffffff', button_style: 'success' } },
                { type: 'event', data: { title: 'Build better emails, live', date: 'Thursday, 18 December', time: '16:00 – 16:45 (GMT+7)', location: 'Online · link sent after you register', description: 'We will build a newsletter from scratch and audit it live.', button_text: 'Register free', button_url: 'https://example.com/rsvp' } },
                { type: 'labeled_divider', data: { label: 'Speakers' } },
                { type: 'testimonial', data: { quote: 'I will show the five checks that keep our emails out of spam folders.', author: 'Minh Pham', role: 'Deliverability lead', company: '{{company.name}}' } },
                footer,
            ],
        },
    },
    {
        id: 'feedback',
        name: 'Feedback request',
        category: 'Lifecycle',
        description: 'Ask for a one-click rating after a purchase or support ticket.',
        colors: ['#ffffff', '#4f8a2a', '#f4f8f0'],
        document: {
            subject: 'Quick question, {{contact.first_name | default: "there"}}: how did we do?',
            preview_text: 'One click. That is all it takes.',
            slots: [
                { type: 'header', data: { brand_name: '{{company.name}}' } },
                { type: 'body_text', data: { content: '<h2>How likely are you to recommend us?</h2><p>Your answer goes straight to the team, and it takes one click.</p>', align: 'center' } },
                { type: 'rating_bar', data: { question: 'How likely are you to recommend {{company.name}} to a friend?', scale_type: '10', base_url: 'https://example.com/nps?score=', low_label: 'Not likely', high_label: 'Very likely' } },
                { type: 'body_text', data: { content: '<p>Thank you for helping us get better.</p>', align: 'center' } },
                footer,
            ],
        },
    },
];
