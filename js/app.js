/* ==========================================================================
   LiveAuction – Main Application Controller
   ========================================================================== */

(function () {
  'use strict';

  // Application State
  let state = loadState();
  let currentUser = loadCurrentUser();
  let activeView = 'dashboard';
  let activeRoomId = state.auctions.find(a => a.status === 'live')?.id || state.auctions[0]?.id;
  let dashboardCategory = 'All';
  let scheduleFilter = 'all';
  let searchQuery = '';
  let simulationEnabled = true;

  // Formatters
  const fmtCurrency = (num) => '$' + Number(num || 0).toLocaleString('en-US');
  const fmtTime = (ts) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  function fmtCountdown(ms) {
    if (ms <= 0) return '00:00:00';
    const totalSec = Math.floor(ms / 1000);
    const hrs = String(Math.floor(totalSec / 3600)).padStart(2, '0');
    const mins = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
    const secs = String(totalSec % 60).padStart(2, '0');
    return `${hrs}:${mins}:${secs}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function loadCurrentUser() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveCurrentUser(user) {
    currentUser = user;
    if (user) {
      localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(user));
    } else {
      localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
    }
  }

  // ========================================================================
  // Toast & Notifications
  // ========================================================================
  function showToast(message, variant = 'info') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${variant}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(20px)';
      toast.style.transition = 'all 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, 4000);
  }

  function pushNotification(text, type = 'info') {
    state.notifications.unshift({
      id: 'NOTIF-' + Date.now() + Math.random().toString(16).slice(2, 6),
      text,
      timestamp: Date.now(),
      read: false,
      type
    });
    if (state.notifications.length > 25) state.notifications.pop();
    saveState(state);
    renderNotifications();
  }

  function renderNotifications() {
    const unreadCount = state.notifications.filter(n => !n.read).length;
    const badge = document.getElementById('notifBadge');
    badge.textContent = unreadCount;
    badge.classList.toggle('hidden', unreadCount === 0);

    const list = document.getElementById('notifList');
    if (!state.notifications.length) {
      list.innerHTML = '<div class="notif-item text-muted">No notifications yet.</div>';
      return;
    }

    list.innerHTML = state.notifications
      .map(n => `
        <div class="notif-item ${n.read ? '' : 'unread'}">
          <div>${escapeHtml(n.text)}</div>
          <span class="notif-item-time">${fmtTime(n.timestamp)}</span>
        </div>
      `)
      .join('');
  }

  // ========================================================================
  // Theme & Navigation
  // ========================================================================
  function initTheme() {
    const saved = localStorage.getItem(STORAGE_KEYS.THEME) || 'light';
    document.documentElement.setAttribute('data-theme', saved);
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem(STORAGE_KEYS.THEME, next);
    if (activeView === 'reports') renderReports();
  }

  const VIEW_META = {
    dashboard: { title: 'Dashboard', subtitle: 'Live auction overview & active lots' },
    'live-room': { title: 'Live Auction Room', subtitle: 'Real-time bidding, countdown & live chat' },
    schedule: { title: 'Auction Schedule', subtitle: 'Ongoing, upcoming, and completed events' },
    'bidder-dashboard': { title: 'My Bids & Wins', subtitle: 'Track your active bids and won items' },
    admin: { title: 'Admin Panel', subtitle: 'Create, manage, and control live auctions' },
    reports: { title: 'Reports & Analytics', subtitle: 'Bidding metrics and leaderboard insights' }
  };

  function switchView(viewId, roomId = null) {
    activeView = viewId;
    if (roomId) activeRoomId = roomId;

    document.querySelectorAll('.view-section').forEach(sec => {
      sec.classList.toggle('active', sec.id === `view-${viewId}`);
    });
    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === viewId);
    });

    const meta = VIEW_META[viewId] || VIEW_META.dashboard;
    document.getElementById('pageTitle').textContent = meta.title;
    document.getElementById('pageSubtitle').textContent = meta.subtitle;

    closeMobileSidebar();
    renderAll();
  }

  function openMobileSidebar() {
    document.getElementById('sidebar').classList.add('open');
    document.getElementById('sidebarBackdrop').classList.add('open');
  }

  function closeMobileSidebar() {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebarBackdrop').classList.remove('open');
  }

  // ========================================================================
  // Auth & User Profile
  // ========================================================================
  function openAuthModal(tab = 'login') {
    document.getElementById('authModal').classList.remove('hidden');
    switchAuthTab(tab);
  }

  function closeAuthModal() {
    document.getElementById('authModal').classList.add('hidden');
  }

  function switchAuthTab(tab) {
    document.querySelectorAll('.auth-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.authTab === tab);
    });
    document.getElementById('loginForm').classList.toggle('hidden', tab !== 'login');
    document.getElementById('registerForm').classList.toggle('hidden', tab !== 'register');
  }

  function renderUserProfile() {
    const area = document.getElementById('userProfileArea');
    if (!currentUser) {
      area.innerHTML = `<button id="openAuthBtn" class="btn btn-primary btn-sm">Sign In / Register</button>`;
      document.getElementById('openAuthBtn').addEventListener('click', () => openAuthModal('login'));
      return;
    }

    const initials = currentUser.name
      .split(' ')
      .map(p => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    area.innerHTML = `
      <div class="user-chip">
        <div class="user-avatar">${escapeHtml(initials)}</div>
        <span>${escapeHtml(currentUser.name)}</span>
        <span class="badge ${currentUser.role === 'admin' ? 'badge-live' : 'badge-neutral'}">${escapeHtml(currentUser.role)}</span>
        <button id="logoutBtn" class="text-btn" title="Sign Out">Sign out</button>
      </div>
    `;
    document.getElementById('logoutBtn').addEventListener('click', () => {
      saveCurrentUser(null);
      showToast('Signed out successfully.', 'info');
      renderAll();
    });
  }

  function loginUser(email, password) {
    const found = state.bidders.find(
      b => b.email.toLowerCase() === email.trim().toLowerCase() && b.password === password
    );
    if (!found) {
      showToast('Invalid email or password.', 'warning');
      return false;
    }
    saveCurrentUser({ id: found.id, name: found.name, email: found.email, role: found.role });
    closeAuthModal();
    showToast(`Welcome back, ${found.name}!`, 'success');
    renderAll();
    return true;
  }

  // ========================================================================
  // Core Bidding Logic
  // ========================================================================
  function placeBid(auctionId, amount, bidder = currentUser) {
    if (!bidder) {
      showToast('Please sign in or register to place a bid.', 'warning');
      openAuthModal('login');
      return false;
    }

    const auction = state.auctions.find(a => a.id === auctionId);
    if (!auction || auction.status !== 'live') {
      showToast('This auction is not currently live.', 'warning');
      return false;
    }

    const minAllowed = auction.highestBidderId ? auction.currentBid + auction.minIncrement : auction.startPrice;
    if (isNaN(amount) || amount < minAllowed) {
      showToast(`Minimum valid bid is ${fmtCurrency(minAllowed)}.`, 'warning');
      return false;
    }

    const previousBidderId = auction.highestBidderId;

    // Record bid
    auction.currentBid = amount;
    auction.highestBidderId = bidder.id;
    auction.highestBidderName = bidder.name;

    // Anti-sniping: extend by 30s if under 30s left
    if (auction.endTime - Date.now() < 30000) {
      auction.endTime += 30000;
    }

    state.bids.unshift({
      id: 'BID-' + Date.now() + Math.random().toString(16).slice(2, 5),
      auctionId: auction.id,
      bidderId: bidder.id,
      bidderName: bidder.name,
      amount,
      timestamp: Date.now()
    });

    // Notify previous highest bidder if outbid
    if (currentUser && previousBidderId === currentUser.id && bidder.id !== currentUser.id) {
      const msg = `Outbid Alert! ${bidder.name} bid ${fmtCurrency(amount)} on ${auction.id} (${auction.title}).`;
      pushNotification(msg, 'outbid');
      showToast(msg, 'warning');
    } else if (bidder.id === currentUser?.id) {
      pushNotification(`You placed a bid of ${fmtCurrency(amount)} on ${auction.id}.`, 'bid');
      showToast(`Bid of ${fmtCurrency(amount)} placed on ${auction.id}!`, 'success');
    }

    // Add system activity chat message
    state.chatMessages.push({
      id: 'MSG-' + Date.now() + Math.random().toString(16).slice(2, 5),
      auctionId: auction.id,
      sender: 'Auctioneer',
      text: `New highest bid: ${fmtCurrency(amount)} by ${bidder.name}`,
      timestamp: Date.now(),
      type: 'system'
    });

    saveState(state);
    renderAll();
    return true;
  }

  // ========================================================================
  // Render Views
  // ========================================================================
  function renderNavCounts() {
    const liveCount = state.auctions.filter(a => a.status === 'live').length;
    document.getElementById('navLiveCount').textContent = liveCount;

    const myBidAuctionIds = currentUser
      ? new Set(state.bids.filter(b => b.bidderId === currentUser.id).map(b => b.auctionId))
      : new Set();
    document.getElementById('navMyBidsCount').textContent = myBidAuctionIds.size;
  }

  function renderDashboard() {
    const now = Date.now();
    const liveAuctions = state.auctions.filter(a => a.status === 'live');
    const upcomingCount = state.auctions.filter(a => a.status === 'upcoming').length;
    const totalVolume = state.auctions.reduce((sum, a) => sum + a.currentBid, 0);

    document.getElementById('statActiveAuctions').textContent = liveAuctions.length;
    document.getElementById('statUpcomingMeta').textContent = `${upcomingCount} upcoming scheduled`;
    document.getElementById('statTotalVolume').textContent = fmtCurrency(totalVolume);
    document.getElementById('statTotalBids').textContent = state.bids.length;
    document.getElementById('statTotalBidders').textContent = state.bidders.length;

    // Featured Spotlight
    const spotlightEl = document.getElementById('featuredSpotlight');
    const featured = liveAuctions.find(a => a.featured) || liveAuctions[0] || state.auctions[0];
    if (featured) {
      spotlightEl.innerHTML = `
        <div>
          <span class="spotlight-tag"><span class="pulse-dot"></span> Featured Live Lot · ${escapeHtml(featured.id)}</span>
          <h2>${escapeHtml(featured.title)}</h2>
          <p>${escapeHtml(featured.description)}</p>
          <div class="spotlight-metrics">
            <div class="spotlight-metric">
              <span>Current Bid</span>
              <strong>${fmtCurrency(featured.currentBid)}</strong>
            </div>
            <div class="spotlight-metric">
              <span>Time Left</span>
              <strong class="countdown-text" data-end="${featured.endTime}" data-status="${featured.status}">${featured.status === 'live' ? fmtCountdown(featured.endTime - now) : featured.status.toUpperCase()}</strong>
            </div>
          </div>
          <button class="btn spotlight-btn" data-enter-room="${featured.id}">Enter Live Room →</button>
        </div>
        <div class="spotlight-img-wrap">
          <img src="${escapeHtml(featured.image)}" alt="${escapeHtml(featured.title)}" />
        </div>
      `;
      spotlightEl.querySelector('[data-enter-room]').addEventListener('click', () => switchView('live-room', featured.id));
    }

    // Live Activity Feed
    const feedEl = document.getElementById('dashboardActivityFeed');
    const recentBids = state.bids.slice(0, 7);
    feedEl.innerHTML = recentBids.length
      ? recentBids
          .map(b => `
            <div class="activity-item">
              <div>
                <strong>${escapeHtml(b.bidderName)}</strong> bid on <span class="text-muted">${escapeHtml(b.auctionId)}</span>
                <div class="text-muted" style="font-size:0.72rem">${fmtTime(b.timestamp)}</div>
              </div>
              <span class="activity-amount">${fmtCurrency(b.amount)}</span>
            </div>
          `)
          .join('')
      : '<p class="text-muted">No bids placed yet.</p>';

    // Active Auctions Grid
    const gridEl = document.getElementById('dashboardAuctionsGrid');
    const filtered = state.auctions.filter(a => {
      const catOk = dashboardCategory === 'All' || a.category === dashboardCategory;
      const searchOk =
        !searchQuery ||
        a.title.toLowerCase().includes(searchQuery) ||
        a.category.toLowerCase().includes(searchQuery) ||
        a.id.toLowerCase().includes(searchQuery);
      return catOk && searchOk;
    });

    if (!filtered.length) {
      gridEl.innerHTML = '<div class="card text-muted">No auctions match your filter.</div>';
      return;
    }

    gridEl.innerHTML = filtered
      .map(a => {
        const badgeClass = a.status === 'live' ? 'badge-live' : a.status === 'upcoming' ? 'badge-upcoming' : 'badge-ended';
        const timeTarget = a.status === 'upcoming' ? a.startTime : a.endTime;
        const timeLabel = a.status === 'ended' ? 'Closed' : fmtCountdown(timeTarget - now);
        return `
          <article class="auction-card">
            <div class="auction-card-img">
              <img src="${escapeHtml(a.image)}" alt="${escapeHtml(a.title)}" />
              <div class="auction-card-badges">
                <span class="badge ${badgeClass}">${a.status === 'live' ? '<span class="pulse-dot"></span> Live' : a.status}</span>
                <span class="cat-chip">${escapeHtml(a.category)}</span>
              </div>
            </div>
            <div class="auction-card-body">
              <div class="lot-title-row">
                <span class="lot-id">${escapeHtml(a.id)}</span>
                <span class="lot-watchers">${a.watchers} watching</span>
              </div>
              <h3 class="auction-card-title">${escapeHtml(a.title)}</h3>
              <p class="auction-card-desc">${escapeHtml(a.description)}</p>
              <div class="auction-card-meta">
                <div>
                  <span class="meta-label">${a.highestBidderName ? 'Current Bid' : 'Starting Bid'}</span>
                  <span class="meta-price">${fmtCurrency(a.currentBid)}</span>
                </div>
                <div style="text-align:right">
                  <span class="meta-label">${a.status === 'upcoming' ? 'Starts In' : 'Time Left'}</span>
                  <span class="meta-timer countdown-text" data-end="${timeTarget}" data-status="${a.status}">${timeLabel}</span>
                </div>
              </div>
              <button class="btn btn-primary w-full" data-open-lot="${a.id}">
                ${a.status === 'live' ? 'Bid Now' : 'View Lot'}
              </button>
            </div>
          </article>
        `;
      })
      .join('');

    gridEl.querySelectorAll('[data-open-lot]').forEach(btn => {
      btn.addEventListener('click', () => switchView('live-room', btn.dataset.openLot));
    });
  }

  function renderLiveRoom() {
    const tabsEl = document.getElementById('roomAuctionTabs');
    tabsEl.innerHTML = state.auctions
      .map(a => `
        <button class="room-tab ${a.id === activeRoomId ? 'active' : ''}" data-room-id="${a.id}">
          ${escapeHtml(a.id)} · ${a.status === 'live' ? 'LIVE' : a.status.toUpperCase()}
        </button>
      `)
      .join('');

    tabsEl.querySelectorAll('.room-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        activeRoomId = btn.dataset.roomId;
        renderLiveRoom();
      });
    });

    const lot = state.auctions.find(a => a.id === activeRoomId) || state.auctions[0];
    if (!lot) return;

    const now = Date.now();
    document.getElementById('roomLotImage').src = lot.image;
    document.getElementById('roomLotImage').alt = lot.title;
    document.getElementById('roomLotId').textContent = lot.id;
    document.getElementById('roomLotWatchers').textContent = `${lot.watchers} watching`;
    document.getElementById('roomLotTitle').textContent = lot.title;
    document.getElementById('roomLotDesc').textContent = lot.description;
    document.getElementById('roomLotCategoryBadge').textContent = lot.category;

    const statusBadge = document.getElementById('roomLotStatusBadge');
    statusBadge.className = `lot-status-overlay ${lot.status === 'live' ? 'badge-live' : lot.status === 'upcoming' ? 'badge-upcoming' : 'badge-ended'}`;
    statusBadge.textContent = lot.status === 'live' ? 'LIVE NOW' : lot.status.toUpperCase();

    document.getElementById('roomCurrentBid').textContent = fmtCurrency(lot.currentBid);
    document.getElementById('roomHighestBidder').textContent = lot.highestBidderName
      ? `Highest: ${lot.highestBidderName}`
      : 'No bids placed yet';

    const timerEl = document.getElementById('roomTimer');
    const timeTarget = lot.status === 'upcoming' ? lot.startTime : lot.endTime;
    const rem = timeTarget - now;
    timerEl.textContent = lot.status === 'ended' ? 'CLOSED' : fmtCountdown(rem);
    timerEl.setAttribute('data-end', timeTarget);
    timerEl.setAttribute('data-status', lot.status);
    timerEl.classList.toggle('urgent', lot.status === 'live' && rem > 0 && rem < 60000);

    document.getElementById('roomMinIncrement').textContent = `Min increment: ${fmtCurrency(lot.minIncrement)}`;

    // Quick bid buttons
    const q1 = lot.minIncrement;
    const q2 = lot.minIncrement * 2;
    const q5 = lot.minIncrement * 5;
    document.getElementById('quickBid1').textContent = `+${fmtCurrency(q1)}`;
    document.getElementById('quickBid2').textContent = `+${fmtCurrency(q2)}`;
    document.getElementById('quickBid5').textContent = `+${fmtCurrency(q5)}`;

    const minValid = lot.highestBidderId ? lot.currentBid + lot.minIncrement : lot.startPrice;
    const bidInput = document.getElementById('customBidInput');
    bidInput.min = minValid;
    bidInput.value = minValid;
    const isLive = lot.status === 'live';
    bidInput.disabled = !isLive;
    document.getElementById('placeBidBtn').disabled = !isLive;
    document.querySelectorAll('.quick-bid-btn').forEach(b => (b.disabled = !isLive));
    document.getElementById('bidFormHint').textContent = isLive
      ? `Enter ${fmtCurrency(minValid)} or higher to lead this lot.`
      : `Bidding is closed (${lot.status}).`;

    // Bid History
    const lotBids = state.bids.filter(b => b.auctionId === lot.id);
    document.getElementById('roomBidCountBadge').textContent = `${lotBids.length} bids`;
    const histBody = document.getElementById('roomBidHistoryBody');
    histBody.innerHTML = lotBids.length
      ? lotBids
          .map((b, idx) => `
            <tr>
              <td><strong>${escapeHtml(b.bidderName)}</strong></td>
              <td class="mono">${fmtCurrency(b.amount)}</td>
              <td class="text-muted">${fmtTime(b.timestamp)}</td>
              <td><span class="badge ${idx === 0 ? 'badge-winning' : 'badge-neutral'}">${idx === 0 ? 'Leading' : 'Outbid'}</span></td>
            </tr>
          `)
          .join('')
      : '<tr><td colspan="4" class="text-muted">No bids yet. Be the first!</td></tr>';

    // Chat Messages
    const chatBox = document.getElementById('roomChatMessages');
    const msgs = state.chatMessages.filter(m => m.auctionId === lot.id);
    chatBox.innerHTML = msgs
      .map(m => {
        const isSelf = currentUser && m.sender === currentUser.name;
        const cls = m.type === 'system' ? 'system' : isSelf ? 'self' : '';
        return `
          <div class="chat-msg ${cls}">
            <div class="chat-msg-meta">
              <span>${escapeHtml(m.sender)}</span>
              <span>${fmtTime(m.timestamp)}</span>
            </div>
            <div>${escapeHtml(m.text)}</div>
          </div>
        `;
      })
      .join('');
    chatBox.scrollTop = chatBox.scrollHeight;
  }

  function renderSchedule() {
    const now = Date.now();
    const listEl = document.getElementById('scheduleList');
    const items = state.auctions.filter(a => scheduleFilter === 'all' || a.status === scheduleFilter);

    if (!items.length) {
      listEl.innerHTML = '<div class="card text-muted">No auctions in this schedule category.</div>';
      return;
    }

    listEl.innerHTML = items
      .map(a => {
        const badgeCls = a.status === 'live' ? 'badge-live' : a.status === 'upcoming' ? 'badge-upcoming' : 'badge-ended';
        const isReminded = state.reminders.includes(a.id);
        const timeText =
          a.status === 'live'
            ? `Ends in ${fmtCountdown(a.endTime - now)}`
            : a.status === 'upcoming'
            ? `Starts in ${fmtCountdown(a.startTime - now)}`
            : `Closed · Winning Bid ${fmtCurrency(a.currentBid)}`;

        return `
          <div class="schedule-card">
            <img class="schedule-thumb" src="${escapeHtml(a.image)}" alt="${escapeHtml(a.title)}" />
            <div class="schedule-info">
              <span class="badge ${badgeCls}">${a.status}</span>
              <h4>${escapeHtml(a.title)}</h4>
              <p class="text-muted">${escapeHtml(a.id)} · ${escapeHtml(a.category)} · ${timeText}</p>
              <div style="margin-top:0.6rem; display:flex; gap:0.5rem;">
                ${
                  a.status === 'live'
                    ? `<button class="btn btn-primary btn-sm" data-join-lot="${a.id}">Join Live Room</button>`
                    : a.status === 'upcoming'
                    ? `<button class="btn btn-outline-red btn-sm" data-remind-lot="${a.id}">${isReminded ? 'Reminder Set ✓' : 'Remind Me'}</button>`
                    : `<button class="btn btn-ghost btn-sm" data-join-lot="${a.id}">View Results</button>`
                }
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('[data-join-lot]').forEach(btn => {
      btn.addEventListener('click', () => switchView('live-room', btn.dataset.joinLot));
    });
    listEl.querySelectorAll('[data-remind-lot]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.remindLot;
        if (!state.reminders.includes(id)) {
          state.reminders.push(id);
          saveState(state);
          showToast(`Reminder set for ${id}!`, 'success');
          renderSchedule();
        }
      });
    });
  }

  function renderBidderDashboard() {
    const authNotice = document.getElementById('bidderAuthNotice');
    const content = document.getElementById('bidderDashboardContent');

    if (!currentUser) {
      authNotice.classList.remove('hidden');
      content.classList.add('hidden');
      return;
    }
    authNotice.classList.add('hidden');
    content.classList.remove('hidden');

    const myBids = state.bids.filter(b => b.bidderId === currentUser.id);
    const myLotIds = [...new Set(myBids.map(b => b.auctionId))];
    const wonLots = state.auctions.filter(a => a.status === 'ended' && a.highestBidderId === currentUser.id);

    const committed = state.auctions
      .filter(a => a.highestBidderId === currentUser.id)
      .reduce((sum, a) => sum + a.currentBid, 0);

    document.getElementById('myActiveBidsCount').textContent = myLotIds.length;
    document.getElementById('myWonCount').textContent = wonLots.length;
    document.getElementById('myCommittedTotal').textContent = fmtCurrency(committed);

    const tbody = document.getElementById('myBidsTableBody');
    tbody.innerHTML = myLotIds.length
      ? myLotIds
          .map(lotId => {
            const lot = state.auctions.find(a => a.id === lotId);
            if (!lot) return '';
            const myMax = Math.max(...myBids.filter(b => b.auctionId === lotId).map(b => b.amount));
            const isLeading = lot.highestBidderId === currentUser.id;
            const bidStatus =
              lot.status === 'ended'
                ? isLeading
                  ? '<span class="badge badge-winning">Won</span>'
                  : '<span class="badge badge-ended">Lost</span>'
                : isLeading
                ? '<span class="badge badge-winning">Winning</span>'
                : '<span class="badge badge-outbid">Outbid</span>';

            return `
              <tr>
                <td><strong>${escapeHtml(lot.id)}</strong> · ${escapeHtml(lot.title)}</td>
                <td class="mono">${fmtCurrency(myMax)}</td>
                <td class="mono">${fmtCurrency(lot.currentBid)}</td>
                <td><span class="badge ${lot.status === 'live' ? 'badge-live' : 'badge-ended'}">${lot.status}</span></td>
                <td>${bidStatus}</td>
                <td><button class="btn btn-sm btn-outline-red" data-go-lot="${lot.id}">Open</button></td>
              </tr>
            `;
          })
          .join('')
      : '<tr><td colspan="6" class="text-muted">You have not placed any bids yet.</td></tr>';

    tbody.querySelectorAll('[data-go-lot]').forEach(btn => {
      btn.addEventListener('click', () => switchView('live-room', btn.dataset.goLot));
    });

    const wonGrid = document.getElementById('wonItemsGrid');
    wonGrid.innerHTML = wonLots.length
      ? wonLots
          .map(w => `
            <article class="auction-card">
              <div class="auction-card-img">
                <img src="${escapeHtml(w.image)}" alt="${escapeHtml(w.title)}" />
                <div class="auction-card-badges">
                  <span class="badge badge-winning">WON</span>
                  <span class="cat-chip">${escapeHtml(w.category)}</span>
                </div>
              </div>
              <div class="auction-card-body">
                <span class="lot-id">${escapeHtml(w.id)}</span>
                <h3 class="auction-card-title">${escapeHtml(w.title)}</h3>
                <div class="auction-card-meta">
                  <div>
                    <span class="meta-label">Winning Price</span>
                    <span class="meta-price">${fmtCurrency(w.currentBid)}</span>
                  </div>
                </div>
                <button class="btn btn-primary w-full" data-receipt-lot="${w.id}">View Official Invoice</button>
              </div>
            </article>
          `)
          .join('')
      : '<div class="card text-muted">No won items yet. Keep bidding in the Live Room!</div>';

    wonGrid.querySelectorAll('[data-receipt-lot]').forEach(btn => {
      btn.addEventListener('click', () => openReceiptModal(btn.dataset.receiptLot));
    });
  }

  function openReceiptModal(lotId) {
    const lot = state.auctions.find(a => a.id === lotId);
    if (!lot) return;
    const buyerFee = Math.round(lot.currentBid * 0.05);
    const total = lot.currentBid + buyerFee;

    document.getElementById('receiptBody').innerHTML = `
      <div class="receipt-row"><span>Invoice #</span><strong class="mono">INV-${escapeHtml(lot.id)}</strong></div>
      <div class="receipt-row"><span>Winner</span><strong>${escapeHtml(lot.highestBidderName || currentUser?.name || 'Bidder')}</strong></div>
      <div class="receipt-row"><span>Item</span><strong>${escapeHtml(lot.title)}</strong></div>
      <div class="receipt-row"><span>Hammer Price</span><strong class="mono">${fmtCurrency(lot.currentBid)}</strong></div>
      <div class="receipt-row"><span>Buyer Premium (5%)</span><strong class="mono">${fmtCurrency(buyerFee)}</strong></div>
      <div class="receipt-row" style="font-size:1.05rem;"><span>Total Due</span><strong class="mono" style="color:var(--primary)">${fmtCurrency(total)}</strong></div>
    `;
    document.getElementById('receiptModal').classList.remove('hidden');
  }

  function renderAdminPanel() {
    const now = Date.now();
    const tbody = document.getElementById('adminAuctionsTableBody');

    tbody.innerHTML = state.auctions
      .map(a => {
        const bidCount = state.bids.filter(b => b.auctionId === a.id).length;
        const badgeCls = a.status === 'live' ? 'badge-live' : a.status === 'upcoming' ? 'badge-upcoming' : 'badge-ended';
        const rem = a.status === 'live' ? fmtCountdown(a.endTime - now) : a.status === 'upcoming' ? fmtCountdown(a.startTime - now) : 'Closed';
        return `
          <tr>
            <td><strong>${escapeHtml(a.id)}</strong><br><span class="text-muted">${escapeHtml(a.title)}</span></td>
            <td class="mono">${fmtCurrency(a.currentBid)}</td>
            <td>${bidCount}</td>
            <td><span class="badge ${badgeCls}">${a.status}</span></td>
            <td class="mono">${rem}</td>
            <td>
              <div class="admin-actions">
                ${
                  a.status !== 'live'
                    ? `<button class="btn btn-sm btn-primary" data-admin-action="start" data-id="${a.id}">Start</button>`
                    : `<button class="btn btn-sm btn-outline-red" data-admin-action="stop" data-id="${a.id}">Stop</button>
                       <button class="btn btn-sm btn-ghost" data-admin-action="extend" data-id="${a.id}">+2m</button>`
                }
                <button class="btn btn-sm btn-ghost" data-admin-action="delete" data-id="${a.id}">Delete</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    tbody.querySelectorAll('[data-admin-action]').forEach(btn => {
      btn.addEventListener('click', () => handleAdminAction(btn.dataset.adminAction, btn.dataset.id));
    });
  }

  function handleAdminAction(action, id) {
    const idx = state.auctions.findIndex(a => a.id === id);
    if (idx === -1) return;
    const lot = state.auctions[idx];

    if (action === 'start') {
      lot.status = 'live';
      lot.startTime = Date.now();
      lot.endTime = Date.now() + 10 * 60 * 1000;
      showToast(`${lot.id} is now LIVE!`, 'success');
    } else if (action === 'stop') {
      lot.status = 'ended';
      lot.endTime = Date.now();
      showToast(`${lot.id} stopped by Admin.`, 'warning');
    } else if (action === 'extend') {
      lot.endTime += 2 * 60 * 1000;
      showToast(`Added 2 minutes to ${lot.id}.`, 'info');
    } else if (action === 'delete') {
      state.auctions.splice(idx, 1);
      if (activeRoomId === id) activeRoomId = state.auctions[0]?.id || null;
      showToast(`Deleted ${id}.`, 'info');
    }

    saveState(state);
    renderAll();
  }

  function renderReports() {
    renderVolumeBarChart(document.getElementById('volumeBarChart'), state.auctions);
    renderCategoryDonutChart(document.getElementById('categoryDonutChart'), state.auctions, state.bids);

    // Top Bidders Leaderboard
    const bidderMap = {};
    state.bids.forEach(b => {
      if (!bidderMap[b.bidderId]) {
        bidderMap[b.bidderId] = { name: b.bidderName, count: 0, maxBid: 0, total: 0 };
      }
      bidderMap[b.bidderId].count += 1;
      bidderMap[b.bidderId].maxBid = Math.max(bidderMap[b.bidderId].maxBid, b.amount);
      bidderMap[b.bidderId].total += b.amount;
    });

    const ranked = Object.values(bidderMap).sort((a, b) => b.total - a.total);
    const tbody = document.getElementById('topBiddersTableBody');
    tbody.innerHTML = ranked.length
      ? ranked
          .map((r, i) => `
            <tr>
              <td><strong>#${i + 1}</strong></td>
              <td>${escapeHtml(r.name)}</td>
              <td>${r.count}</td>
              <td class="mono">${fmtCurrency(r.maxBid)}</td>
              <td class="mono" style="color:var(--primary);font-weight:700">${fmtCurrency(r.total)}</td>
            </tr>
          `)
          .join('')
      : '<tr><td colspan="5" class="text-muted">No bidding data available.</td></tr>';
  }

  function renderAll() {
    renderUserProfile();
    renderNotifications();
    renderNavCounts();

    if (activeView === 'dashboard') renderDashboard();
    if (activeView === 'live-room') renderLiveRoom();
    if (activeView === 'schedule') renderSchedule();
    if (activeView === 'bidder-dashboard') renderBidderDashboard();
    if (activeView === 'admin') renderAdminPanel();
    if (activeView === 'reports') renderReports();
  }

  // ========================================================================
  // Real-Time Timers & Simulation Engine
  // ========================================================================
  function tickTimers() {
    const now = Date.now();
    let changed = false;

    state.auctions.forEach(a => {
      if (a.status === 'upcoming' && now >= a.startTime) {
        a.status = 'live';
        changed = true;
        pushNotification(`${a.id} (${a.title}) is now LIVE!`, 'info');
        showToast(`${a.id} just went LIVE!`, 'success');
      } else if (a.status === 'live' && now >= a.endTime) {
        a.status = 'ended';
        changed = true;
        if (currentUser && a.highestBidderId === currentUser.id) {
          const msg = `Congratulations! You won ${a.id} for ${fmtCurrency(a.currentBid)}!`;
          pushNotification(msg, 'win');
          showToast(msg, 'success');
        }
      }
    });

    if (changed) {
      saveState(state);
      renderAll();
      return;
    }

    // Update visible countdown texts smoothly without full re-render
    document.querySelectorAll('.countdown-text').forEach(el => {
      const status = el.dataset.status;
      if (status === 'ended') return;
      const end = Number(el.dataset.end);
      el.textContent = fmtCountdown(end - now);
    });

    if (activeView === 'live-room') {
      const timerEl = document.getElementById('roomTimer');
      const status = timerEl.getAttribute('data-status');
      if (status !== 'ended') {
        const rem = Number(timerEl.getAttribute('data-end')) - now;
        timerEl.textContent = fmtCountdown(rem);
        timerEl.classList.toggle('urgent', status === 'live' && rem > 0 && rem < 60000);
      }
    }
  }

  function runSimulationStep() {
    if (!simulationEnabled) return;
    const liveLots = state.auctions.filter(a => a.status === 'live');
    if (!liveLots.length) return;

    const bots = state.bidders.filter(b => b.id.startsWith('usr-bot-'));
    if (!bots.length) return;

    // 55% chance of simulated bid, 45% chance of simulated chat
    const targetLot = liveLots[Math.floor(Math.random() * liveLots.length)];
    const bot = bots[Math.floor(Math.random() * bots.length)];

    if (Math.random() < 0.55 && targetLot.highestBidderId !== bot.id) {
      const stepMultiplier = Math.random() < 0.7 ? 1 : 2;
      const newAmount = targetLot.currentBid + targetLot.minIncrement * stepMultiplier;
      placeBid(targetLot.id, newAmount, bot);
    } else {
      const phrases = [
        'Great condition on this lot!',
        'Watching closely as the timer winds down.',
        'That reserve is definitely met now.',
        'Bidding heating up in the room!',
        'Is provenance documentation included?'
      ];
      state.chatMessages.push({
        id: 'MSG-' + Date.now(),
        auctionId: targetLot.id,
        sender: bot.name,
        text: phrases[Math.floor(Math.random() * phrases.length)],
        timestamp: Date.now(),
        type: 'user'
      });
      if (state.chatMessages.length > 80) state.chatMessages.shift();
      saveState(state);
      if (activeView === 'live-room' && activeRoomId === targetLot.id) {
        renderLiveRoom();
      }
    }
  }

  // ========================================================================
  // Event Listeners
  // ========================================================================
  function bindEvents() {
    // Sidebar navigation
    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    document.getElementById('openSidebarBtn').addEventListener('click', openMobileSidebar);
    document.getElementById('closeSidebarBtn').addEventListener('click', closeMobileSidebar);
    document.getElementById('sidebarBackdrop').addEventListener('click', closeMobileSidebar);

    // Theme & Search
    document.getElementById('themeToggleBtn').addEventListener('click', toggleTheme);
    document.getElementById('globalSearchInput').addEventListener('input', (e) => {
      searchQuery = e.target.value.trim().toLowerCase();
      if (activeView !== 'dashboard') switchView('dashboard');
      else renderDashboard();
    });

    // Simulator toggle
    document.getElementById('toggleSimBtn').addEventListener('click', (e) => {
      simulationEnabled = !simulationEnabled;
      e.target.textContent = simulationEnabled ? 'Pause Simulation' : 'Resume Simulation';
      showToast(`Real-time simulator ${simulationEnabled ? 'resumed' : 'paused'}.`, 'info');
    });

    // Notifications dropdown
    const notifDropdown = document.getElementById('notifDropdown');
    document.getElementById('notificationBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      notifDropdown.classList.toggle('hidden');
    });
    document.getElementById('markAllReadBtn').addEventListener('click', () => {
      state.notifications.forEach(n => (n.read = true));
      saveState(state);
      renderNotifications();
    });
    document.addEventListener('click', (e) => {
      if (!notifDropdown.contains(e.target) && e.target.id !== 'notificationBtn') {
        notifDropdown.classList.add('hidden');
      }
    });

    // Dashboard category filters
    document.getElementById('dashboardCategoryFilters').addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-pill');
      if (!btn) return;
      dashboardCategory = btn.dataset.category;
      document.querySelectorAll('#dashboardCategoryFilters .filter-pill').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      renderDashboard();
    });

    // Schedule filters
    document.getElementById('scheduleStatusFilters').addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-pill');
      if (!btn) return;
      scheduleFilter = btn.dataset.status;
      document.querySelectorAll('#scheduleStatusFilters .filter-pill').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      renderSchedule();
    });

    // Live Room Bidding
    document.querySelectorAll('.quick-bid-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const lot = state.auctions.find(a => a.id === activeRoomId);
        if (!lot) return;
        const mult = Number(btn.dataset.multiplier);
        const amount = lot.currentBid + lot.minIncrement * mult;
        placeBid(lot.id, amount);
      });
    });

    document.getElementById('placeBidForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const amount = Number(document.getElementById('customBidInput').value);
      placeBid(activeRoomId, amount);
    });

    // Live Room Chat
    document.getElementById('roomChatForm').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!currentUser) {
        showToast('Sign in to send chat messages.', 'warning');
        openAuthModal('login');
        return;
      }
      const input = document.getElementById('roomChatInput');
      const text = input.value.trim();
      if (!text) return;
      state.chatMessages.push({
        id: 'MSG-' + Date.now(),
        auctionId: activeRoomId,
        sender: currentUser.name,
        text,
        timestamp: Date.now(),
        type: 'user'
      });
      input.value = '';
      saveState(state);
      renderLiveRoom();
    });

    // Auth Modal
    document.getElementById('closeAuthModalBtn').addEventListener('click', closeAuthModal);
    document.getElementById('bidderPromptSignInBtn').addEventListener('click', () => openAuthModal('login'));
    document.querySelectorAll('.auth-tab').forEach(btn => {
      btn.addEventListener('click', () => switchAuthTab(btn.dataset.authTab));
    });

    document.getElementById('loginForm').addEventListener('submit', (e) => {
      e.preventDefault();
      loginUser(document.getElementById('loginEmail').value, document.getElementById('loginPassword').value);
    });

    document.getElementById('demoBidderLoginBtn').addEventListener('click', () => {
      loginUser('bidder@liveauction.com', 'demo');
    });

    document.getElementById('demoAdminLoginBtn').addEventListener('click', () => {
      loginUser('admin@liveauction.com', 'admin');
    });

    document.getElementById('registerForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('regName').value.trim();
      const email = document.getElementById('regEmail').value.trim().toLowerCase();
      const password = document.getElementById('regPassword').value;

      if (state.bidders.some(b => b.email.toLowerCase() === email)) {
        showToast('An account with this email already exists.', 'warning');
        return;
      }
      const newUser = {
        id: 'usr-' + Date.now(),
        name,
        email,
        password,
        role: 'bidder'
      };
      state.bidders.push(newUser);
      saveState(state);
      saveCurrentUser({ id: newUser.id, name: newUser.name, email: newUser.email, role: newUser.role });
      closeAuthModal();
      showToast(`Account created! Welcome, ${name}.`, 'success');
      renderAll();
    });

    // Receipt Modal
    document.getElementById('closeReceiptModalBtn').addEventListener('click', () => {
      document.getElementById('receiptModal').classList.add('hidden');
    });
    document.getElementById('printReceiptBtn').addEventListener('click', () => window.print());

    // Admin Create Auction
    document.getElementById('createAuctionForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const now = Date.now();
      const title = document.getElementById('adminTitle').value.trim();
      const category = document.getElementById('adminCategory').value;
      const status = document.getElementById('adminStatus').value;
      const startPrice = Number(document.getElementById('adminStartPrice').value);
      const minIncrement = Number(document.getElementById('adminIncrement').value);
      const durationMins = Number(document.getElementById('adminDuration').value);
      const image = document.getElementById('adminImagePreset').value;
      const description = document.getElementById('adminDescription').value.trim();

      const nextNum = 101 + state.auctions.length + Math.floor(Math.random() * 10);
      const newLot = {
        id: `LOT-${nextNum}`,
        title,
        category,
        description,
        image,
        startPrice,
        currentBid: startPrice,
        minIncrement,
        highestBidderId: null,
        highestBidderName: null,
        status,
        startTime: status === 'live' ? now : now + 10 * 60 * 1000,
        endTime: (status === 'live' ? now : now + 10 * 60 * 1000) + durationMins * 60 * 1000,
        watchers: 12,
        featured: false
      };

      state.auctions.unshift(newLot);
      saveState(state);
      e.target.reset();
      showToast(`Created ${newLot.id} (${newLot.title})!`, 'success');
      renderAll();
    });

    document.getElementById('resetDemoDataBtn').addEventListener('click', () => {
      state = createSeedState();
      saveState(state);
      activeRoomId = state.auctions[0]?.id;
      showToast('Demo data reset to defaults.', 'info');
      renderAll();
    });

    // CSV Export
    document.getElementById('exportCsvBtn').addEventListener('click', () => {
      const headers = ['Lot ID', 'Title', 'Category', 'Status', 'Current Bid', 'Highest Bidder'];
      const rows = state.auctions.map(a => [
        a.id,
        `"${a.title.replace(/"/g, '""')}"`,
        a.category,
        a.status,
        a.currentBid,
        `"${(a.highestBidderName || 'None').replace(/"/g, '""')}"`
      ]);
      const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'liveauction-report.csv';
      a.click();
      URL.revokeObjectURL(url);
      showToast('CSV report downloaded.', 'success');
    });

    window.addEventListener('resize', () => {
      if (activeView === 'reports') renderReports();
    });
  }

  // ========================================================================
  // Bootstrap
  // ========================================================================
  initTheme();
  bindEvents();
  renderAll();
  setInterval(tickTimers, 1000);
  setInterval(runSimulationStep, 7500);
})();
