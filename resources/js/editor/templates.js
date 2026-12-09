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

import { LIBRARY, LIBRARY_CATEGORIES } from './templates-library.js';

export const TEMPLATE_CATEGORIES = ['Onboarding', 'Newsletter', 'Promotion', 'Transactional', 'Lifecycle', 'Events', ...LIBRARY_CATEGORIES];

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
    {
        id: 'order-confirmation',
        name: 'Order confirmation',
        category: 'Transactional',
        description: 'Confirm a purchase with the receipt and what happens next.',
        colors: ['#ffffff', '#4f8a2a', '#f4f8f0'],
        document: {
            subject: 'Order {{order.number}} confirmed ✔',
            preview_text: 'Thanks for your order. Here is your receipt.',
            slots: [
                { type: 'header', data: { brand_name: '{{company.name}}', tagline: 'Order confirmation' } },
                { type: 'body_text', data: { content: '<h2>Thanks, {{contact.first_name | default: "there"}}!</h2><p>We have your order and are getting it ready. You will get another email when it ships.</p>', align: 'left' } },
                { type: 'order_receipt', data: { order_number: '{{order.number}}', order_date: '{{order.date}}', currency: '$', items: [
                    { item: 'Linen shirt', qty: 1, unit_price: '48.00', total: '48.00' },
                    { item: 'Canvas tote', qty: 2, unit_price: '15.00', total: '30.00' },
                ], subtotal: '78.00', shipping: '5.00', tax: '6.24', grand_total: '89.24', notes: 'Estimated delivery: 3–5 working days.' } },
                { type: 'button', data: { text: 'Track your order', url: 'https://example.com/orders', style: 'primary', align: 'center' } },
                footer,
            ],
        },
    },
    {
        id: 'password-reset',
        name: 'Password reset',
        category: 'Transactional',
        description: 'A short, safe reset link with an expiry note.',
        colors: ['#ffffff', '#13210d', '#f4f8f0'],
        document: {
            subject: 'Reset your {{company.name}} password',
            preview_text: 'This link works for the next 60 minutes.',
            slots: [
                { type: 'header', data: { brand_name: '{{company.name}}' } },
                { type: 'body_text', data: { content: '<h2>Reset your password</h2><p>Hi {{contact.first_name | default: "there"}}, someone asked to reset the password for {{contact.email}}. If it was you, use the button below. The link works for 60 minutes.</p>', align: 'left' } },
                { type: 'button', data: { text: 'Choose a new password', url: '{{reset_url}}', style: 'primary', align: 'left' } },
                { type: 'divider', data: {} },
                { type: 'body_text', data: { content: '<p><small>Did not ask for this? You can ignore this email; your password stays the same.</small></p>', align: 'left' } },
                footer,
            ],
        },
    },
    {
        id: 'invoice',
        name: 'Monthly invoice',
        category: 'Transactional',
        description: 'Billing summary with usage figures and a pay button.',
        colors: ['#13210d', '#4f8a2a', '#ffffff'],
        document: {
            subject: 'Your {{company.name}} invoice for {{invoice.month}}',
            preview_text: 'Amount due: {{invoice.total}}. Paid automatically on {{invoice.due_date}}.',
            slots: [
                { type: 'header', data: { brand_name: '{{company.name}}', tagline: 'Billing' } },
                { type: 'stat_box', data: { heading: 'This month', stats: [
                    { value: '{{invoice.total}}', label: 'Amount due' },
                    { value: '12,480', label: 'Emails sent' },
                    { value: '{{invoice.due_date}}', label: 'Due date' },
                ] } },
                { type: 'data_table', data: { heading: 'Invoice {{invoice.number}}', headers: ['Item', 'Qty', 'Amount'], rows: [
                    { cells: ['Growth plan', '1', '$49.00'] },
                    { cells: ['Extra contacts (2,000)', '1', '$10.00'] },
                    { cells: ['Total', '', '$59.00'] },
                ] } },
                { type: 'button', data: { text: 'View and pay invoice', url: 'https://example.com/billing', style: 'primary', align: 'center' } },
                footer,
            ],
        },
    },
    {
        id: 're-engagement',
        name: 'We miss you',
        category: 'Lifecycle',
        description: 'Win back inactive subscribers with an offer and an easy way out.',
        colors: ['#3b1d0f', '#e0781f', '#fff7ef'],
        document: {
            subject: 'It has been a while, {{contact.first_name | default: "friend"}}',
            preview_text: 'Here is 20% off if you want to come back.',
            slots: [
                { type: 'header', data: { brand_name: '{{company.name}}' } },
                { type: 'hero', data: { badge: 'We miss you', title: 'Come back for 20% off', subtitle: 'A lot has changed since your last visit. Here is a small thank-you to see what is new.', button_text: 'See what is new', button_url: 'https://example.com/new', bg_color: '#3b1d0f', text_color: '#ffffff', button_style: 'light' } },
                { type: 'coupon_code', data: { headline: 'Your welcome-back code', discount_badge: '20% OFF', code: 'COMEBACK20', expires_at: 'Valid for 14 days', button_text: 'Use my code', button_url: 'https://example.com/shop' } },
                { type: 'body_text', data: { content: '<p>Not interested any more? <a href="{{unsubscribe_url}}">Unsubscribe in one click</a>, no hard feelings.</p>', align: 'center' } },
                footer,
            ],
        },
    },
    ...LIBRARY,
];
