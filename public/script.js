// 1. App Configuration & Movie Database
const movies = [
    { id: 1, title: 'Unexpected Family', genre: 'Drama', emoji: '🏠', color: 'bg-yellow-500' },
    { id: 2, title: 'The Last Horizon', genre: 'Sci-Fi', emoji: '🌌', color: 'bg-indigo-600' },
    { id: 3, title: 'Sonic Speedster', genre: 'Animation', emoji: '🦔', color: 'bg-blue-600' },
    { id: 4, title: 'Deep Ocean Blue', genre: 'Adventure', emoji: '🌊', color: 'bg-teal-500' },
    { id: 5, title: 'Gotham Knight', genre: 'Action', emoji: '🦇', color: 'bg-zinc-800' },
    { id: 6, title: 'Spider Web', genre: 'Action', emoji: '🕷️', color: 'bg-red-600' }
];

const BOOKING_COOLDOWN_MS = 2 * 60 * 1000; 
const SEAT_LOCK_DURATION_MS = 2 * 60 * 1000; 

let state = {
    user: null,
    movie: movies[0],
    time: null,
    seats: [],
    paymentMethod: null,
    currentScreen: 'login-screen'
};

// --- 2. PERSISTENT SYSTEM LOCK LOGIC ---

function getGlobalLocks() {
    const data = localStorage.getItem('tsc_seat_locks');
    return data ? JSON.parse(data) : {};
}

function saveGlobalLocks(data) {
    localStorage.setItem('tsc_seat_locks', JSON.stringify(data));
}

function updateSeatTimerUI() {
    const banner = document.getElementById('seat-timer-banner');
    const text = document.getElementById('seat-timer-text');
    if (!banner || !text || !state.movie || !state.time) return;

    const locks = getGlobalLocks();
    const key = `${state.movie.title}_${state.time}`;
    const activeLock = locks[key];

    if (activeLock) {
        const remaining = Math.ceil((SEAT_LOCK_DURATION_MS - (Date.now() - activeLock.timestamp)) / 1000);
        if (remaining > 0) {
            banner.classList.remove('hidden');
            text.textContent = `SYSTEM LOCK: PREVIOUS SEATS RELEASE IN ${remaining}S`;
            return;
        }
    }
    banner.classList.add('hidden');
}

// System Heartbeat Timer
setInterval(() => {
    if (state.currentScreen === 'checkout-screen') updateCooldownUI();
    
    if (state.currentScreen === 'seats-screen') {
        updateSeatTimerUI();
        
        const locks = getGlobalLocks();
        let changed = false;
        Object.keys(locks).forEach(key => {
            if (Date.now() - locks[key].timestamp > SEAT_LOCK_DURATION_MS) {
                delete locks[key];
                changed = true;
            }
        });
        if (changed) {
            saveGlobalLocks(locks);
            renderSeatMap(); 
        }
    }
}, 1000);

// --- 3. NAVIGATION & SEARCH ---

function showScreen(id) {
    state.currentScreen = id; 
    document.querySelectorAll('.screen-container').forEach(s => s.classList.remove('active'));
    const target = document.getElementById(id);
    if (target) target.classList.add('active');
    
    const header = document.getElementById('main-header');
    if (header) header.classList.toggle('hidden', id === 'login-screen');
    
    lucide.createIcons();
}

function filterMovies() {
    const query = document.getElementById('movie-search').value.toLowerCase();
    const filtered = movies.filter(m => m.title.toLowerCase().includes(query) || m.genre.toLowerCase().includes(query));
    renderMovies(filtered);
    const noRes = document.getElementById('no-results');
    if (noRes) noRes.classList.toggle('hidden', filtered.length > 0);
}

// --- 4. AUTHENTICATION & USER UI ---

function updateUserUI() {
    const emailEl = document.getElementById('header-user-name');
    const roleEl = document.getElementById('header-user-role');
    
    if (state.user) {
        // Extract Name from Email (e.g., admin@gmail.com -> ADMIN)
        const namePrefix = state.user.email.split('@')[0].toUpperCase();
        if (emailEl) emailEl.textContent = state.user.role === 'Admin' ? 'ADMIN' : namePrefix;
        if (roleEl) roleEl.textContent = state.user.role;
        
        // Ensure header loyalty shows if logged in
        const hLoyalty = document.getElementById('header-loyalty');
        if (hLoyalty) hLoyalty.classList.remove('hidden');
    }
}

function getRemainingCooldown() {
    const lastBooking = localStorage.getItem(`last_booking_${state.user?.email}`);
    if (!lastBooking) return 0;
    const remaining = BOOKING_COOLDOWN_MS - (Date.now() - parseInt(lastBooking));
    return remaining > 0 ? Math.ceil(remaining / 1000) : 0;
}

function updateCooldownUI() {
    const seconds = getRemainingCooldown();
    const banner = document.getElementById('cooldown-banner');
    const text = document.getElementById('cooldown-text');
    const payBtn = document.getElementById('final-pay-btn');

    if (seconds > 0) {
        if (banner) banner.classList.remove('hidden');
        if (text) text.textContent = `SYSTEM COOLDOWN: PLEASE WAIT ${seconds}S TO BOOK AGAIN`;
        if (payBtn) payBtn.disabled = true;
    } else {
        if (banner) banner.classList.add('hidden');
    }
}

async function handleLogin() {
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-pass').value;
    if (!email || !password) return alert("Please enter credentials.");
    try {
        const res = await fetch('/api/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        const data = await res.json();
        if (res.ok) {
            state.user = data.user;
            localStorage.setItem('node_user', JSON.stringify(state.user));
            updateUserUI();
            showScreen('home-screen');
        }
    } catch (e) { alert("Server Offline"); }
}

function logout() { localStorage.removeItem('node_user'); location.reload(); }

// --- 5. BOOKING FLOW ---

function selectMovie(id) {
    state.movie = movies.find(m => m.id === id);
    document.getElementById('time-movie-title').textContent = state.movie.title;
    document.getElementById('time-movie-genre').textContent = state.movie.genre;
    const emojiEl = document.getElementById('time-movie-emoji');
    if (emojiEl) emojiEl.textContent = state.movie.emoji;
    showScreen('time-screen');
}

function confirmTime(timeStr) {
    state.time = timeStr;
    state.seats = [];
    renderSeatMap();
    showScreen('seats-screen');
}

function renderSeatMap() {
    const map = document.getElementById('seat-map');
    if (!map) return;
    map.innerHTML = '';
    const rows = ['K','J','H','G','F','E','D','C','B','A'];
    
    const locks = getGlobalLocks();
    const lockKey = `${state.movie.title}_${state.time}`;
    const lockedSeats = locks[lockKey]?.seats || [];

    rows.forEach(row => {
        const rowDiv = document.createElement('div');
        rowDiv.className = 'flex gap-2 items-center';
        rowDiv.innerHTML = `<span class="w-8 font-bold text-[10px] text-gray-600">${row}</span>`;
        for (let i = 1; i <= 16; i++) {
            if (i === 3 || i === 15) rowDiv.appendChild(Object.assign(document.createElement('div'), {className: 'w-4'}));
            const id = row + (i < 10 ? '0' + i : i);
            const isLocked = lockedSeats.includes(id);
            
            const btn = document.createElement('button');
            btn.className = `seat border-2 ${isLocked ? 'bg-gray-800 border-gray-800 cursor-not-allowed' : 'bg-white border-white text-black'}`;
            btn.textContent = i < 10 ? '0' + i : i;
            
            if (!isLocked) {
                btn.onclick = () => {
                    if (state.seats.includes(id)) {
                        state.seats = state.seats.filter(s => s !== id);
                        btn.style.backgroundColor = 'white';
                    } else {
                        if (state.seats.length >= 6) return alert("Max 6 seats");
                        state.seats.push(id);
                        btn.style.backgroundColor = '#f2e205';
                    }
                    document.getElementById('total-price').textContent = `RM ${(state.seats.length * 15).toFixed(2)}`;
                    document.getElementById('confirm-seats-btn').disabled = state.seats.length === 0;
                };
            }
            rowDiv.appendChild(btn);
        }
        map.appendChild(rowDiv);
    });
}

// --- 6. CHECKOUT & FINALIZE ---

function goToSummary() {
    document.getElementById('sum-title').textContent = state.movie.title;
    document.getElementById('sum-seats').textContent = state.seats.join(', ');
    document.getElementById('sum-time').textContent = state.time;
    document.getElementById('sum-count').textContent = state.seats.length;
    const posterEl = document.getElementById('sum-poster');
    if (posterEl) posterEl.textContent = state.movie.emoji; 
    showScreen('summary-screen');
}

function goToCheckout() {
    document.getElementById('check-title').textContent = state.movie.title;
    document.getElementById('check-total').textContent = `RM ${(state.seats.length * 15).toFixed(2)}`;
    state.paymentMethod = null;
    const cardInput = document.getElementById('card-input-section');
    if (cardInput) cardInput.classList.add('hidden');
    document.getElementById('final-pay-btn').disabled = true;
    updateCooldownUI();
    showScreen('checkout-screen');
}

function selectPaymentMethod(method) {
    state.paymentMethod = method;
    const cardInput = document.getElementById('card-input-section');
    if (cardInput) cardInput.classList.toggle('hidden', method !== 'Card');
    
    if (getRemainingCooldown() === 0) {
        if (method !== 'Card') document.getElementById('final-pay-btn').disabled = false;
        else validateCardLength();
    }
}

function validateCardLength() {
    if (getRemainingCooldown() > 0) return;
    const val = document.getElementById('card-number').value.replace(/\s/g, '');
    const payBtn = document.getElementById('final-pay-btn');
    if (payBtn) payBtn.disabled = (val.length < 16);
}

async function finalizeBooking() {
    if (getRemainingCooldown() > 0) return alert("Cooldown active.");
    let cardNo = state.paymentMethod === 'Card' ? document.getElementById('card-number').value : "N/A";

    try {
        const res = await fetch('/api/booking', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                user_email: state.user.email, movie: state.movie.title, genre: state.movie.genre,
                time: state.time, seats: state.seats, price: (state.seats.length * 15).toFixed(2),
                method: state.paymentMethod, card_info: cardNo
            })
        });

        if (res.ok) {
            alert("Success! Seats locked for 2 minutes.");
            
            const locks = getGlobalLocks();
            const key = `${state.movie.title}_${state.time}`;
            locks[key] = { seats: [...state.seats], timestamp: Date.now() };
            saveGlobalLocks(locks);
            
            localStorage.setItem(`last_booking_${state.user.email}`, Date.now());
            state.seats = [];
            showScreen('home-screen');
        }
    } catch (e) { alert("Error connecting to server."); }
}

// --- 7. JOURNEY DASHBOARD & LOYALTY ---

async function renderJourney() {
    const res = await fetch(`/api/history/${state.user.email}`);
    const history = await res.json();
    const list = document.getElementById('timeline-list');
    
    let total = 0; let genreCounts = {};
    history.forEach(t => {
        total += parseFloat(t.price);
        if (t.genre) genreCounts[t.genre] = (genreCounts[t.genre] || 0) + 1;
    });

    let fav = Object.keys(genreCounts).reduce((a, b) => genreCounts[a] > genreCounts[b] ? a : b, '-');
    document.getElementById('stat-genre').textContent = fav.toUpperCase();
    document.getElementById('stat-count').textContent = history.length;
    document.getElementById('stat-spending').textContent = `RM ${total.toFixed(2)}`;

    let status = "Bronze"; let color = "text-orange-600"; let icon = "shield";
    if (history.length >= 10) { status = "Silver"; color = "text-gray-400"; icon = "award"; }
    if (history.length >= 20) { status = "Gold"; color = "text-yellow-500"; icon = "crown"; }

    const sText = document.getElementById('stat-status');
    const sIcon = document.getElementById('status-icon');
    if (sText) { sText.textContent = status; sText.className = `text-xl font-black ${color}`; }
    if (sIcon) { sIcon.className = `w-10 h-10 ${color} badge-pulse`; sIcon.setAttribute('data-lucide', icon); }
    
    const hLoyalty = document.getElementById('header-loyalty');
    if (hLoyalty) { hLoyalty.classList.remove('hidden'); document.getElementById('header-status-text').textContent = status; }

    list.innerHTML = history.map(t => `
        <div class="relative pb-2">
            <div class="absolute -left-[45px] top-1 w-6 h-6 bg-yellow-500 rounded-full border-4 border-[#0a0a0b]"></div>
            <div class="bg-white/5 border border-white/10 p-6 rounded-3xl">
                <p class="text-[8px] font-black text-yellow-500 mb-1 uppercase">${new Date(t.booking_date).toLocaleDateString()}</p>
                <h4 class="font-black text-white uppercase">${t.movie_title}</h4>
                <p class="text-[10px] text-gray-400 uppercase">Seats: ${t.seats} • Time: ${t.movie_time || 'N/A'}</p>
            </div>
        </div>`).join('');
    lucide.createIcons();
}

function renderMovies(list) {
    const grid = document.getElementById('movie-grid');
    if (!grid) return;
    grid.innerHTML = list.map(m => `
        <div onclick="selectMovie(${m.id})" class="bg-[#151518] rounded-3xl overflow-hidden border border-white/5 cursor-pointer hover:border-yellow-500 transition shadow-2xl group">
            <div class="h-48 ${m.color} flex items-center justify-center text-6xl group-hover:scale-110 transition-all duration-500">${m.emoji}</div>
            <div class="p-5"><p class="text-[9px] font-black text-gray-500 uppercase mb-1 tracking-widest">${m.genre}</p><h3 class="font-black text-sm uppercase text-white">${m.title}</h3></div>
        </div>`).join('');
}

document.addEventListener('DOMContentLoaded', () => {
    const saved = localStorage.getItem('node_user');
    if (saved) { 
        state.user = JSON.parse(saved); 
        updateUserUI(); 
        showScreen('home-screen'); 
    }
    renderMovies(movies);
    lucide.createIcons();
});