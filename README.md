# LiveAuction – Live Auction Portal

A modern, responsive web-based live auction portal built with **HTML5**, **CSS3**, and **Vanilla JavaScript** (`localStorage` persistence, real-time countdowns, automated bidding simulation, and HTML5 Canvas analytics).

## Key Features
- **Dashboard**: Live KPI statistics, featured spotlight lot, live bidder activity feed, category filters, and search.
- **Live Auction Room**: Lot switcher, real-time countdown timer with urgency pulse, quick-bid & custom bid controls, anti-sniping extension, bid history table, and live room chat.
- **Auction Schedule**: Filterable ongoing, upcoming, and completed events with reminder toggles.
- **Bidder Account & Dashboard**: Registration/login (plus 1-click Demo Bidder & Demo Admin), active bids tracking (Winning/Outbid), won items, and printable official invoice modal.
- **Admin Panel**: Create new auction lots, start/stop/extend (+2m)/delete auctions, and reset demo data.
- **Reports & Analytics**: HTML5 Canvas bar chart (bid volume by lot), donut chart (bids by category), top bidders leaderboard, and CSV report export.
- **UI & UX**: Professional Red (`#DC2626`), White (`#FFFFFF`), and Light Red (`#FEE2E2`) theme, Dark Mode toggle, toast & bell notifications, and responsive mobile drawer navigation.

## Project Structure
```
live-auction-portal/
├── index.html          # Semantic HTML5 layout & views
├── css/
│   └── styles.css      # Responsive theme, dark mode & animations
├── js/
│   ├── data.js         # Seed data & localStorage state helpers
│   ├── charts.js       # HTML5 Canvas bar & donut charts
│   └── app.js          # Bidding engine, simulator & UI controller
├── assets/
│   └── images/         # Product photography
└── README.md
```

## How to Run
Open `index.html` directly in any modern web browser, or serve the folder with a static server (e.g., `npx serve .` or VS Code Live Server).
