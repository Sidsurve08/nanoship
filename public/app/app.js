const root = document.documentElement;
const themeBtn = document.getElementById('appThemeBtn');
const savedTheme = localStorage.getItem('ns-theme') || 'light';
root.setAttribute('data-theme', savedTheme);
themeBtn.textContent = savedTheme === 'dark' ? 'Light' : 'Dark';
themeBtn.onclick = () => {
  const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  root.setAttribute('data-theme', next);
  localStorage.setItem('ns-theme', next);
  themeBtn.textContent = next === 'dark' ? 'Light' : 'Dark';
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

let state = {
  tab: 'home',
  feedScope: 'following',
  posts: [
    { id: 1, name: 'Maya', username: 'maya.v', city: 'Mumbai', text: 'Prefer real conversations over small talk. Follow back if you agree.', color: 'tile-sand', likes: 24, liked: false },
    { id: 2, name: 'Rohan', username: 'rohan.dev', city: 'Pune', text: 'Quiet week ahead. Looking forward to meeting thoughtful people.', color: 'tile-sage', likes: 19, liked: true },
  ],
  suggested: [
    { id: 101, name: 'Zoya', username: 'zoya.k', city: 'Mumbai', reason: '3 mutual friends', color: 'tile-clay', followed: false },
    { id: 102, name: 'Kabir', username: 'kabir.m', city: 'Mumbai', reason: 'Same city', color: 'tile-espresso', followed: false },
    { id: 103, name: 'Ananya', username: 'ananya.s', city: 'Bengaluru', reason: 'Fresh start', color: 'tile-ochre', followed: false },
  ],
  mutuals: [
    { name: 'Maya', username: 'maya.v', color: 'tile-sand', last: 'Glad we followed back.' }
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
        ${state.suggested.concat([{name:'Maya',color:'tile-sand'}]).map(u => `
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
            <div class="user-row">
              <div class="mini-avatar ${p.color}">${p.name[0]}</div>
              <div>
                <div style="font-weight:600;font-size:0.9rem;">${p.name}</div>
                <div style="font-size:0.75rem;color:var(--muted);">@${p.username} · ${p.city}</div>
              </div>
            </div>
          </div>
          <div class="tile ${p.color}">${p.text}</div>
          <div class="card-actions">
            <button class="btn-secondary" style="padding:6px 12px;font-size:0.8rem;" onclick="toggleLike(${p.id})">${p.liked ? 'Liked' : 'Like'} · ${p.likes}</button>
            <button class="btn-secondary" style="padding:6px 12px;font-size:0.8rem;color:var(--muted);" onclick="alert('Post reported for review.')">Report</button>
          </div>
        </article>
      `).join('')}
    `;
  } else if (state.tab === 'discover') {
    view.innerHTML = `
      <div style="padding:16px;">
        <h3 class="serif" style="font-size:1.25rem;font-weight:500;margin-bottom:12px;">Suggested for you</h3>
        <input class="input" type="search" placeholder="Search by name, username, or city" style="margin-bottom:14px;" />
        ${state.suggested.map(u => `
          <div class="card" style="margin:0 0 10px;padding:12px;display:flex;align-items:center;justify-content:space-between;">
            <div class="user-row">
              <div class="mini-avatar ${u.color}">${u.name[0]}</div>
              <div>
                <div style="font-weight:600;font-size:0.9rem;">${u.name}</div>
                <div style="font-size:0.76rem;color:var(--muted);">${u.reason} · ${u.city}</div>
              </div>
            </div>
            <button class="${u.followed ? 'btn-secondary' : 'btn-primary'}" style="padding:7px 14px;font-size:0.8rem;" onclick="toggleFollow(${u.id})">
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
          <h3 class="serif" style="font-size:1.25rem;font-weight:500;margin-bottom:12px;">Write a note</h3>
          <textarea id="postText" class="textarea" rows="4" placeholder="Share something honest..." style="margin-bottom:12px;"></textarea>
          <select id="postColor" class="select" style="margin-bottom:14px;">
            <option value="tile-sand">Warm Sand</option>
            <option value="tile-clay">Terracotta Clay</option>
            <option value="tile-sage">Sage Green</option>
            <option value="tile-espresso">Espresso</option>
            <option value="tile-ochre">Muted Ochre</option>
            <option value="tile-ink">Ink</option>
          </select>
          <button class="btn-primary" style="width:100%;" onclick="createPost()">Publish Post</button>
        </div>
      </div>
    `;
  } else if (state.tab === 'chat') {
    view.innerHTML = `
      <div style="padding:16px;">
        <h3 class="serif" style="font-size:1.25rem;font-weight:500;margin-bottom:4px;">Messages</h3>
        <p style="font-size:0.82rem;color:var(--muted);margin-bottom:14px;">Unlocked only for mutual follows.</p>
        ${state.mutuals.map(m => `
          <div class="card" style="margin:0 0 10px;padding:12px;display:flex;justify-content:space-between;align-items:center;">
            <div class="user-row">
              <div class="mini-avatar ${m.color}">${m.name[0]}</div>
              <div>
                <div style="font-weight:600;font-size:0.9rem;">${m.name}</div>
                <div style="font-size:0.78rem;color:var(--muted);">${m.last}</div>
              </div>
            </div>
            <div style="display:flex;gap:6px;">
              <button class="btn-secondary" style="padding:6px 10px;font-size:0.78rem;" onclick="alert('Voice call requires LiveKit keys on the server.')">Voice</button>
              <button class="btn-secondary" style="padding:6px 10px;font-size:0.78rem;" onclick="alert('Video call requires LiveKit keys on the server.')">Video</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  } else if (state.tab === 'profile') {
    view.innerHTML = `
      <div style="padding:28px 16px;text-align:center;">
        <div class="story-ring" style="display:inline-block;margin-bottom:12px;">
          <div class="story-avatar tile-espresso" style="width:76px;height:76px;font-size:1.5rem;">Y</div>
        </div>
        <h2 class="serif" style="font-size:1.35rem;font-weight:500;margin-bottom:4px;">Your Profile</h2>
        <p style="color:var(--muted);font-size:0.86rem;margin-bottom:18px;">@you · 18+ · Mutual-follow profile</p>
        <div style="display:flex;gap:10px;justify-content:center;">
          <button class="btn-secondary" onclick="localStorage.removeItem('ns-terms-ok');location.reload();">Terms & Privacy</button>
          <button class="btn-primary" onclick="window.location='/'">Download Page</button>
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
