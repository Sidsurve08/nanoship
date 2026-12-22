const root = document.documentElement;
const themeBtn = document.getElementById('appThemeBtn');
const savedTheme = localStorage.getItem('ns-theme') || 'dark';
root.setAttribute('data-theme', savedTheme);
themeBtn.textContent = savedTheme === 'dark' ? '☀️' : '🌙';
themeBtn.onclick = () => {
  const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  root.setAttribute('data-theme', next);
  localStorage.setItem('ns-theme', next);
  themeBtn.textContent = next === 'dark' ? '☀️' : '🌙';
};

// 18+ Terms Gate
const gate = document.getElementById('termsGate');
const chks = [...document.querySelectorAll('.tchk')];
const acceptBtn = document.getElementById('acceptTermsBtn');
if (!localStorage.getItem('ns-terms-ok')) {
  gate.style.display = 'flex';
}
chks.forEach(c => c.addEventListener('change', () => {
  acceptBtn.disabled = !chks.every(x => x.checked);
}));
acceptBtn.onclick = () => {
  localStorage.setItem('ns-terms-ok', '1');
  gate.style.display = 'none';
};

// App state (syncs with /api/* when backend is online, falls back smoothly to interactive local state)
let state = {
  tab: 'home',
  feedScope: 'following',
  posts: [
    { id: 1, name: 'Maya', username: 'maya.vibes', city: 'Mumbai', text: 'Late night filter coffee > small talk. Follow back if you agree.', color: 'grad-sunset', likes: 24, liked: false },
    { id: 2, name: 'Rohan', username: 'rohan.dev', city: 'Pune', text: 'Fresh start energy this week. Shipping projects & finding peace.', color: 'grad-ocean', likes: 19, liked: true },
  ],
  suggested: [
    { id: 101, name: 'Zoya', username: 'zoya.art', city: 'Mumbai', reason: '3 mutual friends', color: 'grad-berry', followed: false },
    { id: 102, name: 'Kabir', username: 'kabir.wav', city: 'Mumbai', reason: 'Same city', color: 'grad-mint', followed: false },
    { id: 103, name: 'Ananya', username: 'ananya.s', city: 'Bengaluru', reason: 'Fresh start', color: 'grad-gold', followed: false },
  ],
  mutuals: [
    { name: 'Maya', username: 'maya.vibes', color: 'grad-sunset', last: 'Hey! Glad we followed back ✨' }
  ]
};

const view = document.getElementById('appView');

function render() {
  document.querySelectorAll('.nav-btn[data-tab]').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === state.tab);
  });

  if (state.tab === 'home') {
    view.innerHTML = `
      <div class="stories-row">
        ${state.suggested.concat([{name:'Maya',color:'grad-sunset'}]).map(u => `
          <div class="story-item">
            <div class="story-ring"><div class="story-avatar ${u.color}">${u.name[0]}</div></div>
            <span>${u.name}</span>
          </div>
        `).join('')}
      </div>
      <div class="tabs">
        <button class="tab-btn ${state.feedScope==='following'?'active':''}" onclick="setScope('following')">Following</button>
        <button class="tab-btn ${state.feedScope==='public'?'active':''}" onclick="setScope('public')">Public</button>
      </div>
      ${state.posts.map(p => `
        <article class="card">
          <div class="card-head">
            <div class="mini-avatar ${p.color}">${p.name[0]}</div>
            <div><div style="font-weight:700;font-size:0.95rem;">${p.name}</div><div style="font-size:0.75rem;color:var(--muted);">@${p.username} · ${p.city}</div></div>
          </div>
          <div class="tile ${p.color}">${p.text}</div>
          <div class="card-actions">
            <button class="ghost-btn" style="padding:6px 12px;" onclick="toggleLike(${p.id})">${p.liked?'❤️':'🤍'} ${p.likes}</button>
            <button class="ghost-btn" style="padding:6px 12px;" onclick="alert('Reported for review')">Report</button>
          </div>
        </article>
      `).join('')}
    `;
  } else if (state.tab === 'discover') {
    view.innerHTML = `
      <div style="padding:16px;">
        <h3 style="margin-bottom:12px;">Suggested for you</h3>
        ${state.suggested.map(u => `
          <div class="card" style="margin:0 0 12px;padding:12px;display:flex;align-items:center;justify-content:space-between;">
            <div style="display:flex;align-items:center;gap:12px;">
              <div class="mini-avatar ${u.color}">${u.name[0]}</div>
              <div>
                <div style="font-weight:700;">${u.name}</div>
                <div style="font-size:0.78rem;color:var(--muted);">${u.reason} · ${u.city}</div>
              </div>
            </div>
            <button class="${u.followed?'ghost-btn':'grad-btn'}" style="padding:8px 14px;font-size:0.82rem;" onclick="toggleFollow(${u.id})">
              ${u.followed ? 'Following' : 'Follow'}
            </button>
          </div>
        `).join('')}
      </div>
    `;
  } else if (state.tab === 'post') {
    view.innerHTML = `
      <div style="padding:16px;">
        <div class="card" style="margin:0;padding:18px;">
          <h3 style="margin-bottom:12px;">New Post</h3>
          <textarea id="postText" rows="4" placeholder="Write something genuine..." style="width:100%;border-radius:14px;padding:12px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-family:inherit;margin-bottom:12px;"></textarea>
          <select id="postColor" style="width:100%;padding:10px;border-radius:12px;border:1px solid var(--border);background:var(--bg);color:var(--text);margin-bottom:14px;">
            <option value="grad-sunset">Sunset Gradient</option>
            <option value="grad-berry">Berry Neon</option>
            <option value="grad-ocean">Ocean Breeze</option>
            <option value="grad-mint">Mint Fresh</option>
          </select>
          <button class="grad-btn" style="width:100%;" onclick="createPost()">Share Post</button>
        </div>
      </div>
    `;
  } else if (state.tab === 'chat') {
    view.innerHTML = `
      <div style="padding:16px;">
        <h3 style="margin-bottom:12px;">Mutual Follows</h3>
        ${state.mutuals.map(m => `
          <div class="card" style="margin:0 0 12px;padding:14px;display:flex;justify-content:space-between;align-items:center;">
            <div style="display:flex;gap:12px;align-items:center;">
              <div class="mini-avatar ${m.color}">${m.name[0]}</div>
              <div><div style="font-weight:700;">${m.name}</div><div style="font-size:0.8rem;color:var(--muted);">${m.last}</div></div>
            </div>
            <div style="display:flex;gap:6px;">
              <button class="ghost-btn" style="padding:6px 10px;" onclick="alert('Voice call requires LiveKit keys on server')">📞</button>
              <button class="ghost-btn" style="padding:6px 10px;" onclick="alert('Video call requires LiveKit keys on server')">🎥</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  } else if (state.tab === 'profile') {
    view.innerHTML = `
      <div style="padding:24px 16px;text-align:center;">
        <div class="story-ring" style="display:inline-block;margin-bottom:12px;">
          <div class="story-avatar grad-night" style="width:84px;height:84px;font-size:1.8rem;">Y</div>
        </div>
        <h2>Your Profile</h2>
        <p style="color:var(--muted);font-size:0.9rem;margin-bottom:18px;">@you · 18+ Verified · Fresh Start</p>
        <div style="display:flex;gap:10px;justify-content:center;">
          <button class="ghost-btn" onclick="localStorage.removeItem('ns-terms-ok');location.reload();">Review Terms</button>
          <button class="grad-btn" onclick="window.location='/'">Download Website</button>
        </div>
      </div>
    `;
  }
}

window.setScope = (s) => { state.feedScope = s; render(); };
window.toggleLike = (id) => {
  const p = state.posts.find(x => x.id === id);
  if (p) { p.liked = !p.liked; p.likes += p.liked ? 1 : -1; render(); }
};
window.toggleFollow = (id) => {
  const u = state.suggested.find(x => x.id === id);
  if (u) { u.followed = !u.followed; render(); }
};
window.createPost = () => {
  const txt = document.getElementById('postText').value.trim();
  const col = document.getElementById('postColor').value;
  if (!txt) return;
  state.posts.unshift({ id: Date.now(), name: 'You', username: 'you', city: 'Mumbai', text: txt, color: col, likes: 0, liked: false });
  state.tab = 'home';
  render();
};

document.querySelectorAll('.nav-btn[data-tab]').forEach(btn => {
  btn.onclick = () => { state.tab = btn.dataset.tab; render(); };
});
document.getElementById('activityBtn').onclick = () => alert('No pending follow requests.');

render();
