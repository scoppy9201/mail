# Blocks

Fields marked * are required. `list of { … }` is an array of objects with those fields.

- header — Header & Logo: brand_name*: text; tagline: text; logo_url: image; show_date: true|false; web_view_url: url
- hero — Hero Headline & Banner: title*: text; subtitle: textarea; badge: text; button_style: one of primary|success|dark|light; button_text: text; button_url: url; bg_color: color; text_color: color
- body_text — Text & Content: content*: HTML (p, h2, h3, strong, em, a, ul, li); align: one of left|center|right
- button — Call to Action Button: text*: text; url*: url; style: one of primary|success|dark|secondary|danger|outline; align: one of center|left|right
- image_banner — Responsive Image Banner: image_url*: image; alt_text*: text; link_url: url; caption: text; border_radius: one of 0px|4px|8px|16px; full_width: true|false
- two_column — 2-Column Card Grid: left_title*: text; right_title*: text; left_body*: textarea; right_body*: textarea; left_image: image; right_image: image; left_button_text: text; right_button_text: text; left_button_url: url; right_button_url: url; reverse_stack_on_mobile: true|false
- three_column — 3-Column Product & Article Grid: heading: text; subtitle: text; columns: list of { title: text, image_url: image, description: textarea, button_text: text, button_url: url }
- four_column — 4-Column Logo / Partner Wall: heading: text; items: list of { label: text, image_url: image, url: url }
- asymmetric_columns — Asymmetric Sidebar & Content Split: ratio*: one of 30_70|70_30; left_title: text; left_image: image; left_body: textarea; left_bg_color: color; right_title: text; right_button_text: text; right_button_url: url; right_bg_color: color; right_body: textarea
- features — Feature Highlights: heading: text; items: list of { icon: text, title: text, text: textarea }
- event — Event Details & RSVP: title*: text; date*: text; time: text; location: text; description: textarea; button_text: text; button_url: url
- gallery — Image Gallery Grid: heading: text; columns: one of 2|3; images: list of { image_url: image, alt: text, caption: text, link_url: url }
- testimonial — Customer Quote & Testimonial: quote*: textarea; author*: text; role: text; company: text; rating: one of 5|4|3
- stat_box — Key Metrics Callout: heading: text; stats: list of { value: text, label: text, change: text }
- social_links — Social Media Links: links: list of { network: select, url: url }
- video_card — Video Preview Thumbnail: video_url*: url; thumbnail_url: image; badge: text; title*: text; subtitle: textarea
- pricing_grid — Pricing & Tier Comparison: heading: text; subtitle: text; tiers: list of { name: text, price: text, frequency: text, features: tags, button_text: text, button_url: url, is_popular: toggle }
- product_catalog — Product Catalog & Cart Grid: section_title: text; section_subtitle: text; columns*: one of 1|2|3; show_badges: true|false; card_background: color; card_border: color; products: list of { title: text, price: text, compare_at_price: text, savings_badge: text, stock_badge: text, image_url: image, button_text: text, button_url: url, description: textarea }
- dynamic_feed — Dynamic Product / Content Feed: heading: text; subtitle: text; items: list of { title: text, price: text, image_url: image, button_url: url, button_text: text, description: textarea }
- rss_feed — Live Blog & RSS Article Feed: heading: text; subtitle: text; items: list of { title: text, published_at: text, author: text, url: url, summary: textarea }
- accordion — Accordion / FAQ Cards: heading: text; subtitle: text; items: list of { question: text, answer: textarea }
- order_receipt — Itemized Receipt & Invoice: order_number*: text; order_date: text; currency: text; items: list of { item: text, qty: number, unit_price: text, total: text }; subtotal: text; shipping: text; tax: text; grand_total*: text; notes: textarea
- data_table — Data & Comparison Table: heading: text; subtitle: text; headers: list of strings; rows: list of { cells: tags }
- coupon_code — Promo Code & Voucher Card: headline*: text; discount_badge: text; code*: text; expires_at: text; button_text: text; button_url: url; description: textarea; card_background: color; border_color: color; code_background: color
- countdown_timer — Urgency & Countdown Banner: badge: text; deadline_text*: text; heading*: text; subtext: textarea; button_text*: text; button_url*: url
- rating_bar — 1-Click NPS / Rating Scale: question*: text; scale_type*: one of 10|5; base_url*: url; low_label*: text; high_label*: text
- app_badges — App Store & Google Play Badges: heading: text; subtitle: text; app_store_url: url; google_play_url: url; align: one of center|left
- divider — Spacer / Divider Line: height: one of 16|24|36|48; show_line: true|false
- labeled_divider — Labeled Section Divider: label*: text; badge_bg: color; text_color: color; line_color: color; padding_y: one of 16|24|36
- html — Custom Raw HTML: html*: textarea
- footer — Footer & Compliance: company_name*: text; address*: text; notice: text; warning: textarea; unsubscribe_url*: url
