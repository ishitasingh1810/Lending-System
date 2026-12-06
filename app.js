addEventListener('error', e => {
  document.body.insertAdjacentHTML('beforeend', '<pre style="padding:20px;color:#b03a63;white-space:pre-wrap">' + e.message + '</pre>');
});

const { useState, useEffect } = React;
const css = s => Object.fromEntries(
  s.split(';').filter(x => x.trim()).map(x => {
    const i = x.indexOf(':');
    return [x.slice(0, i).trim().replace(/-([a-z])/g, (m, c) => c.toUpperCase()), x.slice(i + 1).trim()];
  })
);
const h = (t, p, ...c) => {
  if (p && typeof p.style === 'string') p = { ...p, style: css(p.style) };
  return React.createElement(t, p, ...c);
};
const html = htm.bind(h);

const inr = n => '₹' + Math.round(n).toLocaleString('en-IN');
const emi = (P, r, n) => {
  r /= 1200;
  return r ? P * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1) : P / n;
};
const today = () => new Date().toISOString().slice(0, 10);

/* ---------- Firebase (falls back to browser-only demo mode until firebase-config.js is filled in) ---------- */
const fbOn = !!(window.firebase && window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey && !/^YOUR_/.test(window.FIREBASE_CONFIG.apiKey));
let auth, db, FV;
if (fbOn) {
  firebase.initializeApp(window.FIREBASE_CONFIG);
  auth = firebase.auth();
  db = firebase.firestore();
  FV = firebase.firestore.FieldValue;
}
const ts = () => FV.serverTimestamp();
const fbErr = c => ({
  'auth/invalid-credential': 'Incorrect email or password',
  'auth/wrong-password': 'Incorrect email or password',
  'auth/user-not-found': 'Incorrect email or password',
  'auth/invalid-email': 'Enter a valid email address',
  'auth/email-already-in-use': 'This email is already registered',
  'auth/weak-password': 'Password is too weak',
  'auth/too-many-requests': 'Too many attempts. Try again later',
  'auth/network-request-failed': 'Network error. Check your connection'
}[c] || 'Something went wrong. Please try again');
const docs = sn => sn.docs
  .map(d => {
    const x = d.data();
    return { ...x, id: d.id, ts: x.createdAt && x.createdAt.toMillis ? x.createdAt.toMillis() : Date.now() };
  })
  .sort((a, b) => b.ts - a.ts);

const DEMO = [
  { owner: 'demo', who: 'Borrower A.K.', amt: 300000, rate: 13.5, n: 24, purpose: 'Education', risk: 'Medium', funded: 120000, status: 'open', paid: 0 },
  { owner: 'demo', who: 'Borrower S.P.', amt: 80000, rate: 10, n: 6, purpose: 'Medical', risk: 'Low', funded: 60000, status: 'open', paid: 0 },
  { owner: 'demo', who: 'Borrower M.D.', amt: 500000, rate: 16, n: 36, purpose: 'Home renovation', risk: 'High', funded: 90000, status: 'open', paid: 0 },
  { owner: 'demo', who: 'Borrower N.V.', amt: 200000, rate: 12, n: 18, purpose: 'Vehicle', risk: 'Medium', funded: 40000, status: 'open', paid: 0 }
];

const seed = {
  users: [
    { id: 'u1', name: 'Admin', email: 'admin@p2p.demo', pw: 'Admin@123', role: 'admin' },
    { id: 'u2', name: 'Riya Sharma', email: 'borrower@p2p.demo', pw: 'Demo@123', role: 'borrower' },
    { id: 'u3', name: 'Arjun Mehta', email: 'lender@p2p.demo', pw: 'Demo@123', role: 'lender' }
  ],
  session: null,
  loans: [
    { id: 'L1', owner: 'u2', who: 'Borrower R.S.', amt: 150000, rate: 11, n: 12, purpose: 'Small business stock', risk: 'Low', funded: 150000, status: 'active', paid: 2 },
    ...DEMO.map((l, i) => ({ ...l, id: 'L' + (i + 2) })).slice(0, 3),
    { id: 'L5', owner: 'x', who: 'Borrower N.V.', amt: 200000, rate: 12, n: 18, purpose: 'Vehicle', risk: 'Medium', funded: 200000, status: 'pending', paid: 0 }
  ],
  invs: [
    { id: 'I1', lender: 'u3', loan: 'L2', amt: 50000 },
    { id: 'I2', lender: 'u3', loan: 'L3', amt: 30000 }
  ],
  txs: [
    { id: 'T1', user: 'u2', t: 'EMI payment (simulated)', amt: 13266, d: '2026-10-05' },
    { id: 'T2', user: 'u3', t: 'Investment (simulated)', amt: 50000, d: '2026-11-02' }
  ],
  notes: [{ user: 'u2', m: 'Your next EMI is due soon.' }]
};
const empty = { users: [], session: null, loans: [], invs: [], txs: [], notes: [] };

const load = () => {
  if (fbOn) return empty;
  try {
    return JSON.parse(localStorage.getItem('p2p')) || seed;
  } catch (e) {
    return seed;
  }
};

const rc = { Low: 'ok', Medium: 'wa', High: 'no' };
const sc = { open: 'ok', active: 'ok', pending: 'wa', rejected: 'no' };

function useCount(t) {
  const [v, s] = useState(0);
  useEffect(() => {
    let a = 0;
    const i = setInterval(() => {
      a += t / 40;
      if (a >= t) {
        a = t;
        clearInterval(i);
      }
      s(a);
    }, 25);
    return () => clearInterval(i);
  }, [t]);
  return v;
}

const Stat = ({ l, v, f = inr }) => {
  const c = useCount(v);
  return html`<div class="card stat tilt"><span>${l}</span><b>${f(c)}</b></div>`;
};

const Bars = ({ data }) => {
  const m = Math.max(...data.map(d => d[1]), 1);
  return html`
    <svg viewBox="0 0 320 140" style="width:100%">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#B69AE8"/>
          <stop offset="1" stop-color="#7851A9"/>
        </linearGradient>
      </defs>
      ${data.map((d, i) => html`
        <g key=${i}>
          <rect x=${12 + i * (296 / data.length)} y=${120 - d[1] / m * 105} width=${Math.min(34, 240 / data.length)} height=${d[1] / m * 105} rx="6" fill="url(#g)"/>
          <text x=${12 + i * (296 / data.length)} y="136" font-size="9" fill="#82768F">${d[0]}</text>
        </g>
      `)}
    </svg>
  `;
};

const Modal = ({ children, close }) => html`
  <div class="modal" onClick=${close}>
    <div class="card" onClick=${e => e.stopPropagation()}>${children}</div>
  </div>
`;

const Tbl = ({ head, rows }) => html`
  <div class="tw">
    <table>
      <thead><tr>${head.map(x => html`<th key=${x}>${x}</th>`)}</tr></thead>
      <tbody>${rows.map((r, i) => html`<tr key=${i}>${r.map((c, j) => html`<td key=${j}>${c}</td>`)}</tr>`)}</tbody>
    </table>
  </div>
`;

function App() {
  const [S, setS] = useState(load);
  const [route, setRoute] = useState(location.hash.slice(1) || 'home');
  const [toast, setT] = useState('');
  const [modal, setModal] = useState(null);
  const [dark, setDark] = useState(false);
  const [ld, setLd] = useState(true);
  const [bell, setBell] = useState(false);
  const [menu, setMenu] = useState(false);
  const [ready, setReady] = useState(!fbOn);

  const say = m => {
    setT(m);
    setTimeout(() => setT(''), 2800);
  };

  useEffect(() => {
    const f = () => {
      setRoute(location.hash.slice(1) || 'home');
      scrollTo(0, 0);
    };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);

  useEffect(() => {
    if (fbOn) return;
    try {
      localStorage.setItem('p2p', JSON.stringify(S));
    } catch (e) {}
  }, [S]);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }, [dark]);

  useEffect(() => {
    const t = setTimeout(() => setLd(false), 1100);
    return () => clearTimeout(t);
  }, []);

  /* Firebase: follow the signed-in user and stream the collections they are allowed to read */
  useEffect(() => {
    if (!fbOn) return;
    let subs = [];
    const clear = () => { subs.forEach(f => f()); subs = []; };
    const off = auth.onAuthStateChanged(fu => {
      clear();
      if (!fu) {
        setS(s => ({ ...s, ...empty }));
        setReady(true);
        return;
      }
      let started = false;
      subs.push(db.collection('users').doc(fu.uid).onSnapshot(d => {
        if (!d.exists) return; // profile is written right after sign-up
        const p = { ...d.data(), id: d.id };
        setS(s => ({ ...s, session: p.id, users: p.role === 'admin' && s.users.length > 1 ? s.users : [p] }));
        setReady(true);
        if (started) return;
        started = true;
        const adm = p.role === 'admin';
        const sub = (q, k) => subs.push(q.onSnapshot(sn => setS(s => ({ ...s, [k]: docs(sn) })), er => say(er.message)));
        sub(db.collection('loans'), 'loans');
        sub(adm ? db.collection('investments') : db.collection('investments').where('lender', '==', p.id), 'invs');
        sub(adm ? db.collection('transactions') : db.collection('transactions').where('user', '==', p.id), 'txs');
        sub(adm ? db.collection('notifications') : db.collection('notifications').where('user', '==', p.id), 'notes');
        if (adm) sub(db.collection('users'), 'users');
      }, er => say(er.message)));
    });
    return () => { clear(); off(); };
  }, []);

  useEffect(() => {
    const mv = e => {
      const c = e.target.closest && e.target.closest('.tilt');
      if (!c) return;
      const r = c.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      c.style.transform = `perspective(700px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg) translateY(-4px)`;
    };
    const ou = e => {
      const c = e.target.closest && e.target.closest('.tilt');
      if (c) c.style.transform = '';
    };
    const scFn = () => document.body.style.setProperty('--sy', scrollY);
    document.addEventListener('mousemove', mv);
    document.addEventListener('mouseout', ou);
    addEventListener('scroll', scFn);
    return () => {
      document.removeEventListener('mousemove', mv);
      document.removeEventListener('mouseout', ou);
      removeEventListener('scroll', scFn);
    };
  }, []);

  const go = r => { location.hash = r; };
  const u = S.users.find(x => x.id === S.session);
  const up = (k, fn) => setS(s => ({ ...s, [k]: fn(s[k]) }));

  /* Data actions: Firestore when configured, browser-only otherwise */
  const A = fbOn ? {
    login: (em, pw, rem) => auth
      .setPersistence(rem ? firebase.auth.Auth.Persistence.LOCAL : firebase.auth.Auth.Persistence.SESSION)
      .then(() => auth.signInWithEmailAndPassword(em, pw)),
    register: n => auth.createUserWithEmailAndPassword(n.email, n.pw).then(c =>
      db.collection('users').doc(c.user.uid).set({ name: n.name, email: n.email, phone: n.phone, role: n.role, createdAt: ts() })),
    reset: em => auth.sendPasswordResetEmail(em),
    logout: () => auth.signOut(),
    addLoan: l => db.collection('loans').add({ ...l, createdAt: ts() }),
    decide: (l, st) => db.collection('loans').doc(l.id).update({ status: st }),
    invest: (l, u2, a) => {
      const b = db.batch();
      b.update(db.collection('loans').doc(l.id), { funded: FV.increment(a), status: l.funded + a >= l.amt ? 'active' : l.status });
      b.set(db.collection('investments').doc(), { lender: u2.id, loan: l.id, amt: a, createdAt: ts() });
      b.set(db.collection('transactions').doc(), { user: u2.id, t: 'Investment (simulated)', amt: a, d: today(), createdAt: ts() });
      return b.commit();
    },
    pay: (l, u2, m) => {
      const b = db.batch();
      b.update(db.collection('loans').doc(l.id), { paid: FV.increment(1) });
      b.set(db.collection('transactions').doc(), { user: u2.id, t: 'EMI payment (simulated)', amt: m, d: today(), createdAt: ts() });
      return b.commit();
    },
    note: (user, m) => db.collection('notifications').add({ user, m, createdAt: ts() }),
    seed: () => {
      const b = db.batch();
      DEMO.forEach(l => b.set(db.collection('loans').doc(), { ...l, createdAt: ts() }));
      return b.commit();
    }
  } : {
    login: (em, pw) => {
      const a = S.users.find(x => x.email === em.toLowerCase() && x.pw === pw);
      if (!a) return Promise.reject({ code: 'auth/invalid-credential' });
      setS(s => ({ ...s, session: a.id }));
      return Promise.resolve();
    },
    register: n => {
      if (S.users.some(x => x.email === n.email)) return Promise.reject({ code: 'auth/email-already-in-use' });
      const x = { id: 'u' + Date.now(), name: n.name, email: n.email, phone: n.phone, pw: n.pw, role: n.role };
      setS(s => ({ ...s, users: [...s.users, x], session: x.id }));
      return Promise.resolve();
    },
    reset: () => Promise.resolve(),
    logout: () => { setS(s => ({ ...s, session: null })); return Promise.resolve(); },
    addLoan: l => { up('loans', ls => [...ls, { ...l, id: 'L' + Date.now() }]); return Promise.resolve(); },
    decide: (l, st) => { up('loans', ls => ls.map(x => x.id === l.id ? { ...x, status: st } : x)); return Promise.resolve(); },
    invest: (l, u2, a) => {
      up('invs', i => [...i, { id: 'I' + Date.now(), lender: u2.id, loan: l.id, amt: a }]);
      up('loans', ls => ls.map(x => x.id === l.id ? { ...x, funded: x.funded + a, status: x.funded + a >= x.amt ? 'active' : x.status } : x));
      up('txs', t => [{ id: 'T' + Date.now(), user: u2.id, t: 'Investment (simulated)', amt: a, d: today() }, ...t]);
      return Promise.resolve();
    },
    pay: (l, u2, m) => {
      up('loans', ls => ls.map(x => x.id === l.id ? { ...x, paid: x.paid + 1 } : x));
      up('txs', t => [{ id: 'T' + Date.now(), user: u2.id, t: 'EMI payment (simulated)', amt: m, d: today() }, ...t]);
      return Promise.resolve();
    },
    note: (user, m) => { up('notes', n => [{ user, m }, ...n]); return Promise.resolve(); },
    seed: () => Promise.resolve()
  };
  const X = { S, u, go, say, A, setModal };

  const priv = ['dash', 'apply', 'repay'].includes(route) && !u;
  const page = priv ? 'login' : route;
  const P = {
    home: Home,
    login: Auth2,
    register: Auth2,
    dash: u && u.role === 'admin' ? Admin : u && u.role === 'lender' ? Lender : Borrower,
    apply: Apply,
    explore: Explore,
    repay: Repay,
    how: Home,
    about: Home
  }[page] || (page.startsWith('loan-') ? LoanDetail : Home);

  const out = () => {
    A.logout().then(() => {
      say('Logged out');
      go('home');
    });
  };

  const L = (r, t) => html`<a href=${'#' + r} class=${route === r ? 'on' : ''}>${t}</a>`;

  if (ld || !ready) {
    return html`<div class="splash"><div class="sphere" style="width:90px;height:90px"></div><span>LavenderLend</span></div>`;
  }

  return html`
    <div>
      <nav>
        <div class="wrap">
          <a class="logo" href="#home"><span class="dot"></span>LavenderLend</a>
          <button class="btn g sm burger" aria-label="Menu" onClick=${() => setMenu(!menu)}>☰</button>
          <div class=${'links' + (menu ? ' open' : '')} onClick=${ev => { if (ev.target.closest('a')) setMenu(false); }}>
            ${L('home', 'Home')}
            ${L('how', 'How It Works')}
            ${L('explore', 'Explore Loans')}
            ${L('about', 'About Us')}
            ${u ? html`
              ${L('dash', 'Dashboard')}
              ${u.role === 'borrower' && L('apply', 'Apply')}
              ${u.role === 'borrower' && L('repay', 'Repay')}
              <span style="position:relative">
                <button class="btn g sm" aria-label="Notifications" onClick=${() => setBell(!bell)}>
                  🔔 ${S.notes.filter(n => n.user === u.id).length}
                </button>
                ${bell && html`
                  <div class="card" style="position:absolute;right:0;top:40px;width:260px;background:var(--w);z-index:30">
                    <b>Notifications</b>
                    ${S.notes.filter(n => n.user === u.id).slice(0, 5).map((n, i) => html`<p key=${i} class="mut">${n.m}</p>`)}
                  </div>
                `}
              </span>
              <button class="btn g sm" onClick=${out}>Logout</button>
            ` : html`
              ${L('login', 'Login')}
              <a class="btn sm" style="color:#fff" href="#register">Get Started</a>
            `}
            <button class="btn g sm" aria-label="Toggle theme" onClick=${() => setDark(!dark)}>◐</button>
          </div>
        </div>
      </nav>
      <div class="fade" key=${page}><${P} ...${X} route=${page}/></div>
      <footer class="wrap mut" style="padding:30px 18px;text-align:center">
        © 2026 LavenderLend · Academic prototype. All payments and investments are simulated; no real money moves.
        <br/>${fbOn ? 'Connected to Firebase' : 'Demo mode: Firebase is not configured, data stays in this browser'}
      </footer>
      ${modal && html`<${Modal} close=${() => setModal(null)}>${modal}<//>`}
      ${toast && html`<div class="toast">${toast}</div>`}
    </div>
  `;
}

function Scene() {
  const r = React.useRef();
  const [ok, setOk] = useState(true);

  useEffect(() => {
    try {
      if (!window.THREE) throw 0;
      const T = THREE;
      const el = r.current;
      const w = el.clientWidth || 320;
      const hh = el.clientHeight || 340;
      const rd = new T.WebGLRenderer({ alpha: true, antialias: true });
      rd.setSize(w, hh);
      rd.setPixelRatio(Math.min(devicePixelRatio, 2));
      el.appendChild(rd.domElement);

      const sc = new T.Scene();
      const cam = new T.PerspectiveCamera(45, w / hh, 0.1, 100);
      cam.position.z = 7;
      sc.add(new T.AmbientLight(0xffffff, 0.7));
      const dl = new T.DirectionalLight(0xffffff, 1);
      dl.position.set(3, 4, 5);
      sc.add(dl);

      const g = new T.Group();
      sc.add(g);
      const core = new T.Mesh(
        new T.IcosahedronGeometry(1.6, 3),
        new T.MeshStandardMaterial({ color: 0xB69AE8, metalness: 0.4, roughness: 0.25 })
      );
      g.add(core);
      const wf = new T.Mesh(
        new T.IcosahedronGeometry(1.95, 1),
        new T.MeshBasicMaterial({ color: 0x7851A9, wireframe: true, transparent: true, opacity: 0.35 })
      );
      g.add(wf);

      const coins = [0, 1, 2].map(() => {
        const c = new T.Mesh(
          new T.CylinderGeometry(0.35, 0.35, 0.08, 32),
          new T.MeshStandardMaterial({ color: 0xD8C7F5, metalness: 0.7, roughness: 0.2 })
        );
        sc.add(c);
        return c;
      });

      let id;
      let t = 0;
      let mx = 0;
      const mm = e => { mx = e.clientX / innerWidth - 0.5; };
      addEventListener('mousemove', mm);

      const loop = () => {
        t += 0.012;
        g.rotation.y = t * 0.6 + mx;
        wf.rotation.x = t * 0.4;
        core.position.y = Math.sin(t) * 0.12;
        coins.forEach((c, i) => {
          const a = t * 0.9 + i * 2.1;
          c.position.set(Math.cos(a) * 2.9, Math.sin(a * 1.3) * 1.2, Math.sin(a) * 1.5);
          c.rotation.x = t * 2;
        });
        rd.render(sc, cam);
        id = requestAnimationFrame(loop);
      };
      loop();

      return () => {
        cancelAnimationFrame(id);
        removeEventListener('mousemove', mm);
        rd.dispose();
        if (rd.domElement.parentNode) el.removeChild(rd.domElement);
      };
    } catch (e) {
      setOk(false);
    }
  }, []);

  return html`
    <div ref=${r} style="position:absolute;inset:0;display:grid;place-items:center">
      ${!ok && html`
        <div class="ring"></div>
        <div class="sphere"></div>
        <div class="coin" style="top:30px;left:12%">₹</div>
        <div class="coin" style="bottom:40px;right:10%;animation-delay:-2s">%</div>
      `}
    </div>
  `;
}

function LoanDetail({ route, S, u, A, say, setModal }) {
  const l = S.loans.find(x => 'loan-' + x.id === route);
  if (!l) return html`<div class="wrap sec">Loan not found. <a href="#explore">Back to loans</a></div>`;
  const m = emi(l.amt, l.rate, l.n);
  const k = S.invs.filter(i => i.loan === l.id).length;

  return html`
    <div class="wrap sec">
      <a href="#explore">← Back to loans</a>
      <h2>${l.purpose}</h2>
      <div class="grid">
        <${Stat} l="Loan amount" v=${l.amt}/>
        <${Stat} l="Interest rate" v=${l.rate} f=${n => n.toFixed(1) + '%'}/>
        <${Stat} l="Duration" v=${l.n} f=${n => Math.round(n) + ' months'}/>
        <${Stat} l="Borrower EMI" v=${m}/>
      </div>
      <div class="card" style="margin-top:16px">
        <div class="row" style="justify-content:space-between">
          <h3>Funding progress</h3>
          <span class=${'badge ' + rc[l.risk]}>${l.risk} risk</span>
        </div>
        <div class="bar"><i style=${'width:' + l.funded / l.amt * 100 + '%'}></i></div>
        <p class="mut">${inr(l.funded)} funded · ${inr(l.amt - l.funded)} remaining · ${k} investors</p>
        <${Tbl} head=${['Total interest', 'Total repayment', 'Borrower']} rows=${[[inr(m * l.n - l.amt), inr(m * l.n), l.who]]}/>
        <button
          class="btn"
          style="margin-top:12px"
          disabled=${l.status !== 'open' || l.funded >= l.amt}
          onClick=${() => u && u.role === 'lender'
            ? setModal(html`<${InvestForm} l=${l} ...${{ u, A, say, setModal }}/>`)
            : say('Log in as a lender to invest')}
        >
          Invest Now
        </button>
      </div>
    </div>
  `;
}

function Home({ go, S }) {
  const faq = [
    ['Is this real money?', 'No. This is a demo; all transactions are simulated.'],
    ['How are loans verified?', 'Admins review each application before it is listed.'],
    ['How is EMI calculated?', 'Standard reducing-balance formula on amount, rate and tenure.']
  ];
  const [o, setO] = useState(-1);

  return html`
    <div class="wrap">
      <section class="hero">
        <div>
          <span class="badge">Peer-to-peer lending</span>
          <h1>Your Money. Your Opportunities. <span class="grad">Your Financial Freedom.</span></h1>
          <p class="mut" style="font-size:1.05rem">A smarter way to connect borrowers and lenders. Borrow with confidence, invest with purpose, and grow together.</p>
          <div class="row">
            <button class="btn" onClick=${() => go('register')}>Start Borrowing</button>
            <button class="btn g" onClick=${() => go('register')}>Start Investing</button>
          </div>
        </div>
        <div class="scene" aria-hidden="true">
          <${Scene}/>
          <div class="card" style="position:absolute;bottom:10px;left:0;padding:10px 14px;font-size:.8rem">Avg. return <b>12.4%</b></div>
        </div>
      </section>

      <div class="grid">
        <${Stat} l="Total Amount Funded" v=${24800000}/>
        <${Stat} l="Active Investors" v=${3420} f=${n => Math.round(n).toLocaleString()}/>
        <${Stat} l="Successful Loans" v=${1865} f=${n => Math.round(n).toLocaleString()}/>
        <${Stat} l="Average Interest Rate" v=${12.4} f=${n => n.toFixed(1) + '%'}/>
      </div>

      <section class="sec" id="how">
        <h2>How It Works</h2>
        <div class="grid">
          ${[
            ['1', 'Create Your Account', 'Sign up as a borrower or lender in a minute.'],
            ['2', 'Connect and Explore', 'Browse verified loan requests or post your own.'],
            ['3', 'Fund or Borrow', 'Invest in loans or receive funding and repay by EMI.']
          ].map(s => html`
            <div class="card tilt" key=${s[0]}>
              <span class="badge">${s[0]}</span>
              <h3>${s[1]}</h3>
              <p class="mut">${s[2]}</p>
            </div>
          `)}
        </div>
      </section>

      <section class="sec">
        <h2>Benefits</h2>
        <div class="grid">
          ${['Transparent rates and risk grades', 'Verified applications', 'Flexible tenures', 'Track every rupee in your dashboard']
            .map(b => html`<div class="card" key=${b}>✦ ${b}</div>`)}
        </div>
      </section>

      <section class="sec">
        <h2>Featured loans</h2>
        <div class="grid">
          ${S.loans.filter(l => l.status === 'open').slice(0, 3).map(l => html`
            <div class="card tilt" key=${l.id}>
              <b>${l.purpose}</b>
              <div class="mut">${inr(l.amt)} · ${l.rate}% · ${l.n} mo</div>
              <div class="bar" style="margin:10px 0"><i style=${'width:' + l.funded / l.amt * 100 + '%'}></i></div>
              <button class="btn sm" onClick=${() => go('explore')}>View</button>
            </div>
          `)}
        </div>
      </section>

      <section class="sec">
        <h2>Testimonials</h2>
        <div class="grid">
          ${[['Priya', 'Funded my course in days. Clear EMI schedule.'], ['Karan', 'I diversified across risk grades easily.']]
            .map(t => html`<div class="card" key=${t[0]}>“${t[1]}”<div class="mut">— ${t[0]} (demo)</div></div>`)}
        </div>
      </section>

      <section class="sec">
        <h2>FAQ</h2>
        ${faq.map((f, i) => html`
          <div class="card" style="margin-bottom:10px;cursor:pointer" key=${i} onClick=${() => setO(o === i ? -1 : i)}>
            <b>${f[0]}</b>
            ${o === i && html`<p class="mut">${f[1]}</p>`}
          </div>
        `)}
      </section>
    </div>
  `;
}

const EM = /^\S+@\S+\.\S+$/;

function Field({ id, label, type = 'text', value, set, blur, err, pw, ac, ph, hint }) {
  const [sh, setSh] = useState(false);
  return html`
    <div class=${'fld' + (err ? ' bad' : '')}>
      <label htmlFor=${id}>${label}</label>
      <div class=${'in' + (pw ? ' pw' : '')}>
        <input id=${id} name=${id} type=${pw && sh ? 'text' : type} value=${value} placeholder=${ph || ''} autoComplete=${ac} onInput=${set} onBlur=${blur} aria-invalid=${!!err}/>
        ${pw && html`<button type="button" class="eye" onClick=${() => setSh(!sh)} aria-label=${sh ? 'Hide password' : 'Show password'}>${sh ? 'Hide' : 'Show'}</button>`}
      </div>
      ${err ? html`<div class="err" role="alert">${err}</div>` : hint ? html`<div class="mut" style="margin-top:5px;font-size:.78rem">${hint}</div>` : null}
    </div>
  `;
}

function Auth2({ route, go, S, A, say }) {
  const reg = route === 'register';
  const rem = (() => { try { return localStorage.getItem('p2p_rem') || ''; } catch (x) { return ''; } })();
  const [f, setF] = useState({ name: '', email: reg ? '' : rem, phone: '', pw: '', pw2: '', role: 'borrower', rem: !!rem });
  const [e, setE] = useState({});
  const [busy, setB] = useState(false);

  const sc2 = [f.pw.length >= 8, /[A-Z]/.test(f.pw), /\d/.test(f.pw), /[^\w]/.test(f.pw)].filter(Boolean).length;
  const col = ['#c4527a', '#c4527a', '#d99a2b', '#6aa84f', '#1f7a45'][sc2];
  const lab = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'][sc2];
  const set = k => ev => setF({ ...f, [k]: ev.target.value });

  const chk = k => {
    const v = f[k];
    if (k === 'name') return v.trim().length < 2 ? 'Enter your full name' : '';
    if (k === 'email') return !EM.test(v) ? 'Enter a valid email address' : reg && S.users.some(a => a.email === v.toLowerCase()) ? 'This email is already registered' : '';
    if (k === 'phone') return !/^\d{10}$/.test(v) ? 'Enter a 10-digit phone number' : '';
    if (k === 'pw') return reg ? (sc2 < 3 ? 'Use 8+ characters with an upper-case letter, number or symbol' : '') : (!v ? 'Enter your password' : '');
    return v !== f.pw ? 'Passwords do not match' : '';
  };

  const bl = k => () => setE(x => ({ ...x, [k]: chk(k) }));

  const sub = ev => {
    ev.preventDefault();
    const x = {};
    (reg ? ['name', 'email', 'phone', 'pw', 'pw2'] : ['email', 'pw']).forEach(k => {
      const m = chk(k);
      if (m) x[k] = m;
    });
    setE(x);
    if (Object.keys(x).length) return;
    setB(true);
    const fail = er => {
      setB(false);
      const m = fbErr(er && er.code);
      setE(er && er.code === 'auth/email-already-in-use' ? { email: m } : { pw: m });
    };
    if (reg) {
      A.register({ name: f.name.trim(), email: f.email.toLowerCase(), phone: f.phone, pw: f.pw, role: f.role })
        .then(() => { say('Account created. Welcome!'); go('dash'); })
        .catch(fail);
    } else {
      A.login(f.email.toLowerCase(), f.pw, f.rem)
        .then(() => {
          try { f.rem ? localStorage.setItem('p2p_rem', f.email) : localStorage.removeItem('p2p_rem'); } catch (x) {}
          say('Welcome back!');
          go('dash');
        })
        .catch(fail);
    }
  };

  const reset = ev => {
    ev.preventDefault();
    if (!EM.test(f.email)) {
      setE({ email: 'Enter your email above first' });
      return;
    }
    A.reset(f.email.toLowerCase())
      .then(() => say(fbOn ? 'If that account exists, a reset link was emailed' : 'Demo mode: no email is sent'))
      .catch(() => say('Could not send the reset email'));
  };

  return html`
    <div class="split">
      <div class="art">
        <div class="artin">
          <div class="sphere" style="width:140px;height:140px;margin:0 auto 28px"></div>
          <h2 style="font-size:2rem">Lend. Borrow. Grow.</h2>
          <p style="opacity:.85;margin:0">A transparent marketplace where borrowers and lenders meet.</p>
          <ul class="pts">
            <li>Verified loan applications</li>
            <li>Clear EMI and return estimates</li>
            <li>Simulated payments, no real money</li>
          </ul>
          ${!reg && !fbOn && html`
            <div>
              <div style="font-size:.78rem;opacity:.8;margin-bottom:8px">Quick demo logins</div>
              <div class="row" style="justify-content:center">
                ${[['Borrower', 'borrower@p2p.demo', 'Demo@123'], ['Lender', 'lender@p2p.demo', 'Demo@123'], ['Admin', 'admin@p2p.demo', 'Admin@123']].map(d => html`
                  <button type="button" class="chip" key=${d[0]} onClick=${() => { setF({ ...f, email: d[1], pw: d[2] }); setE({}); }}>${d[0]}</button>
                `)}
              </div>
            </div>
          `}
        </div>
      </div>
      <div class="pane">
        <form class="card authcard" noValidate onSubmit=${sub}>
          <a class="logo" href="#home" style="margin-bottom:18px"><span class="dot"></span>LavenderLend</a>
          <h2 style="margin-bottom:4px">${reg ? 'Create your account' : 'Welcome back'}</h2>
          <p class="mut" style="margin:0 0 6px">${reg ? 'Join as a borrower or lender in a minute.' : 'Log in to continue to your dashboard.'}</p>
          ${reg && html`
            <div class="fld">
              <label>I want to</label>
              <div class="seg">
                ${[['borrower', 'Borrow money'], ['lender', 'Invest money']].map(r => html`
                  <button type="button" key=${r[0]} class=${f.role === r[0] ? 'on' : ''} onClick=${() => setF({ ...f, role: r[0] })}>${r[1]}</button>
                `)}
              </div>
            </div>
            <${Field} id="name" label="Full name" value=${f.name} set=${set('name')} blur=${bl('name')} err=${e.name} ac="name" ph="Riya Sharma"/>
          `}
          <${Field} id="email" label="Email" type="email" value=${f.email} set=${set('email')} blur=${bl('email')} err=${e.email} ac="email" ph="you@example.com"/>
          ${reg && html`<${Field} id="phone" label="Phone number" type="tel" value=${f.phone} set=${set('phone')} blur=${bl('phone')} err=${e.phone} ac="tel" ph="10-digit mobile number"/>`}
          <${Field} id="pw" label="Password" pw=${true} value=${f.pw} set=${set('pw')} blur=${bl('pw')} err=${e.pw} ac=${reg ? 'new-password' : 'current-password'} ph=${reg ? 'Create a password' : 'Enter your password'}/>
          ${reg && html`
            <div class="meter">${[0, 1, 2, 3].map(i => html`<i key=${i} style=${i < sc2 ? 'background:' + col : ''}></i>`)}</div>
            <div class="mut" style="font-size:.78rem;margin-top:5px">Password strength: <b style=${'color:' + col}>${f.pw ? lab : '—'}</b></div>
            <${Field} id="pw2" label="Confirm password" pw=${true} value=${f.pw2} set=${set('pw2')} blur=${bl('pw2')} err=${e.pw2} ac="new-password" ph="Re-enter your password"/>
          `}
          ${reg ? html`<div style="height:20px"></div>` : html`
            <div class="row" style="justify-content:space-between;margin:16px 0 20px">
              <label class="chk"><input type="checkbox" checked=${f.rem} onChange=${() => setF({ ...f, rem: !f.rem })}/>Remember me</label>
              <a href="#login" onClick=${reset}>Forgot password?</a>
            </div>
          `}
          <button class="btn" style="width:100%;height:46px" disabled=${busy}>${busy && html`<span class="spin"></span>`}${busy ? 'Please wait…' : reg ? 'Create account' : 'Log in'}</button>
          <p class="mut" style="text-align:center;margin:18px 0 0">${reg ? html`Already have an account? <a href="#login">Log in</a>` : html`New here? <a href="#register">Create an account</a>`}</p>
        </form>
      </div>
    </div>
  `;
}

function Borrower({ u, S, go }) {
  const mine = S.loans.filter(l => l.owner === u.id);
  const act = mine.filter(l => l.status === 'active');
  const tot = mine.reduce((a, l) => a + l.amt, 0);
  const rem = act.reduce((a, l) => a + emi(l.amt, l.rate, l.n) * (l.n - l.paid), 0);
  const nx = act[0] && emi(act[0].amt, act[0].rate, act[0].n);
  const prog = act[0] ? act[0].paid / act[0].n * 100 : 0;

  return html`
    <div class="wrap sec">
      <div class="row" style="justify-content:space-between">
        <h2>Welcome, ${u.name.split(' ')[0]}</h2>
        <button class="btn" onClick=${() => go('apply')}>Apply for a New Loan</button>
      </div>
      <div class="grid">
        <${Stat} l="Total Borrowed" v=${tot}/>
        <${Stat} l="Active Loan Amount" v=${act.reduce((a, l) => a + l.amt, 0)}/>
        <${Stat} l="Remaining Balance" v=${rem}/>
        <${Stat} l="Next EMI Due" v=${nx || 0}/>
      </div>
      <div class="grid" style="margin-top:16px">
        <div class="card">
          <h3>Loan status</h3>
          ${mine.length ? mine.map(l => html`
            <div key=${l.id} class="row" style="justify-content:space-between;margin:6px 0">
              ${inr(l.amt)} · ${l.purpose}
              <span class=${'badge ' + sc[l.status]}>${l.status}</span>
            </div>
          `) : html`<p class="mut">No applications yet.</p>`}
          <h3 style="margin-top:14px">Repayment progress</h3>
          <div class="bar"><i style=${'width:' + prog + '%'}></i></div>
          <p class="mut">${Math.round(prog)}% repaid · <a href="#repay">Open schedule</a></p>
        </div>
        <div class="card">
          <h3>Notifications</h3>
          ${S.notes.filter(n => n.user === u.id).slice(0, 5).map((n, i) => html`<p key=${i} class="mut">🔔 ${n.m}</p>`)}
        </div>
      </div>
      <div class="card" style="margin-top:16px">
        <h3>Recent transactions</h3>
        <${Tbl} head=${['Date', 'Type', 'Amount']} rows=${S.txs.filter(t => t.user === u.id).map(t => [t.d, t.t, inr(t.amt)])}/>
      </div>
    </div>
  `;
}

function Apply({ u, A, say, go }) {
  const [st, setSt] = useState(1);
  const [f, setF] = useState({ amt: 100000, rate: 12, n: 12, purpose: '', inc: '', emp: 'Salaried', d: '' });
  const [e, setE] = useState('');
  const [busy, setB] = useState(false);

  const set = k => ev => setF({ ...f, [k]: ev.target.value });
  const m = emi(+f.amt, +f.rate, +f.n);
  const tot = m * f.n;

  if (u.role !== 'borrower') return html`<div class="wrap sec">Only borrowers can apply.</div>`;

  const next = () => {
    if (st === 1 && (f.amt < 5000 || f.amt > 1000000 || f.rate < 5 || f.rate > 30)) {
      setE('Amount ₹5,000–10,00,000 and rate 5–30%');
      return;
    }
    if (st === 2 && (!f.purpose.trim() || !(+f.inc > 0))) {
      setE('Add a purpose and monthly income');
      return;
    }
    setE('');
    setSt(st + 1);
  };

  const submit = () => {
    setB(true);
    A.addLoan({
      owner: u.id,
      who: 'Borrower ' + u.name.split(' ').map(x => x[0]).join('.'),
      amt: +f.amt,
      rate: +f.rate,
      n: +f.n,
      purpose: f.purpose.trim(),
      risk: f.rate > 15 ? 'High' : f.rate > 11 ? 'Medium' : 'Low',
      funded: 0,
      status: 'pending',
      paid: 0,
      income: +f.inc,
      employment: f.emp,
      details: f.d
    })
      .then(() => A.note(u.id, 'Application submitted. Awaiting admin verification.'))
      .then(() => {
        say('Application submitted');
        setSt(4);
      })
      .catch(er => say(er.message))
      .then(() => setB(false));
  };

  return html`
    <div class="wrap sec" style="max-width:720px">
      <h2>Loan application · Step ${Math.min(st, 3)} of 3</h2>
      <div class="bar"><i style=${'width:' + Math.min(st, 3) * 33.3 + '%'}></i></div>
      <div class="card" style="margin-top:14px">
        ${st === 1 && html`
          <label>Loan amount (${inr(f.amt)})<input type="number" value=${f.amt} onInput=${set('amt')}/></label>
          <label>Interest rate % p.a.<input type="number" step="0.5" value=${f.rate} onInput=${set('rate')}/></label>
          <label>
            Duration (months)
            <select value=${f.n} onChange=${set('n')}>${[6, 12, 18, 24, 36, 48].map(x => html`<option key=${x}>${x}</option>`)}</select>
          </label>
        `}
        ${st === 2 && html`
          <label>Loan purpose<input value=${f.purpose} onInput=${set('purpose')}/></label>
          <label>Monthly income (₹)<input type="number" value=${f.inc} onInput=${set('inc')}/></label>
          <label>
            Employment
            <select value=${f.emp} onChange=${set('emp')}>
              <option>Salaried</option>
              <option>Self-employed</option>
              <option>Student</option>
            </select>
          </label>
          <label>Additional details<textarea rows="3" value=${f.d} onInput=${set('d')}></textarea></label>
        `}
        ${st === 3 && html`<p>Review: <b>${inr(f.amt)}</b> for ${f.n} months at ${f.rate}% for <b>${f.purpose}</b>.</p>`}
        ${st === 4 && html`
          <h3>✓ Application submitted</h3>
          <p class="mut">An admin will review it. Track status on your dashboard.</p>
          <button class="btn" onClick=${() => go('dash')}>Go to dashboard</button>
        `}
        ${st < 4 && html`
          <div class="card" style="background:var(--l);margin-top:14px">
            <b>EMI ${inr(m)}</b>/month
            <div class="mut">Total interest ${inr(tot - f.amt)} · Total repayment ${inr(tot)}</div>
          </div>
          <div class="err">${e}</div>
          <div class="row">
            ${st > 1 && html`<button class="btn g" onClick=${() => setSt(st - 1)}>Back</button>`}
            ${st < 3
              ? html`<button class="btn" onClick=${next}>Next</button>`
              : html`<button class="btn" disabled=${busy} onClick=${submit}>${busy ? 'Submitting…' : 'Submit application'}</button>`}
          </div>
        `}
      </div>
    </div>
  `;
}

function Explore({ S, u, A, say, go, setModal }) {
  const [q, setQ] = useState('');
  const [risk, setR] = useState('All');
  const [sort, setSo] = useState('rate');

  let ls = S.loans.filter(
    l => l.status === 'open' &&
      (risk === 'All' || l.risk === risk) &&
      (l.purpose + l.who).toLowerCase().includes(q.toLowerCase())
  );
  ls = [...ls].sort((a, b) => sort === 'rate' ? b.rate - a.rate : sort === 'amt' ? b.amt - a.amt : a.n - b.n);

  const inv = l => {
    if (!u) return go('login');
    if (u.role !== 'lender') return say('Log in as a lender to invest');
    setModal(html`<${InvestForm} l=${l} ...${{ u, A, say, setModal }}/>`);
  };

  return html`
    <div class="wrap sec">
      <h2>Explore loans</h2>
      <div class="row">
        <input style="max-width:260px" placeholder="Search purpose or borrower" value=${q} onInput=${e => setQ(e.target.value)}/>
        <select style="width:auto" value=${risk} onChange=${e => setR(e.target.value)}>
          ${['All', 'Low', 'Medium', 'High'].map(x => html`<option key=${x}>${x}</option>`)}
        </select>
        <select style="width:auto" value=${sort} onChange=${e => setSo(e.target.value)}>
          <option value="rate">Highest rate</option>
          <option value="amt">Largest amount</option>
          <option value="n">Shortest term</option>
        </select>
      </div>
      <div class="grid" style="margin-top:16px">
        ${ls.map(l => html`
          <div class="card tilt" key=${l.id}>
            <div class="row" style="justify-content:space-between">
              <b>${l.purpose}</b>
              <span class=${'badge ' + rc[l.risk]}>${l.risk} risk</span>
            </div>
            <div class="mut">${l.who}</div>
            <p>${inr(l.amt)} · ${l.rate}% · ${l.n} mo</p>
            <div class="bar"><i style=${'width:' + l.funded / l.amt * 100 + '%'}></i></div>
            <div class="mut" style="margin:6px 0 10px">${inr(l.amt - l.funded)} remaining</div>
            <div class="row">
              <button class="btn sm" onClick=${() => inv(l)}>Invest Now</button>
              <button class="btn g sm" onClick=${() => go('loan-' + l.id)}>Details</button>
            </div>
          </div>
        `)}
        ${!ls.length && html`<p class="mut">No loans match.</p>`}
      </div>
    </div>
  `;
}

function InvestForm({ l, u, A, say, setModal }) {
  const [a, setA] = useState(10000);
  const [c, setC] = useState(false);
  const [busy, setB] = useState(false);
  const left = l.amt - l.funded;
  const ret = a * l.rate / 100 * l.n / 12;

  const go2 = () => {
    if (!(a >= 1000 && a <= left)) {
      say('Enter ₹1,000 to ' + inr(left));
      return;
    }
    setB(true);
    A.invest(l, u, +a)
      .then(() => {
        setModal(null);
        say('Simulated investment recorded');
      })
      .catch(er => {
        setB(false);
        say(er.message);
      });
  };

  return html`
    <h3>${l.purpose}</h3>
    <div class="mut">${l.who} · ${l.rate}% · ${l.n} months · ${l.risk} risk</div>
    <label>Investment amount<input type="number" value=${a} onInput=${e => setA(+e.target.value)}/></label>
    <div class="card" style="background:var(--l);margin:12px 0">
      Estimated return: <b>${inr(ret)}</b>
      <div class="mut">Total payout ${inr(+a + ret)} (illustrative)</div>
    </div>
    ${c ? html`
      <p><b>Confirm simulated investment of ${inr(a)}?</b> No real money is moved.</p>
      <div class="row">
        <button class="btn" disabled=${busy} onClick=${go2}>${busy ? 'Saving…' : 'Confirm'}</button>
        <button class="btn g" onClick=${() => setC(false)}>Back</button>
      </div>
    ` : html`
      <div class="row">
        <button class="btn" onClick=${() => setC(true)}>Review</button>
        <button class="btn g" onClick=${() => setModal(null)}>Cancel</button>
      </div>
    `}
  `;
}

function Lender({ u, S, go }) {
  const mine = S.invs.filter(i => i.lender === u.id);
  const ln = i => S.loans.find(l => l.id === i.loan);
  const tot = mine.reduce((a, i) => a + i.amt, 0);
  const ex = mine.reduce((a, i) => {
    const l = ln(i);
    return a + (l ? i.amt * l.rate / 100 * l.n / 12 : 0);
  }, 0);
  const dist = ['Low', 'Medium', 'High'].map(r => [r, mine.filter(i => ln(i) && ln(i).risk === r).reduce((a, i) => a + i.amt, 0)]);

  return html`
    <div class="wrap sec">
      <div class="row" style="justify-content:space-between">
        <h2>Welcome, ${u.name.split(' ')[0]}</h2>
        <button class="btn" onClick=${() => go('explore')}>Explore Investment Opportunities</button>
      </div>
      <div class="grid">
        <${Stat} l="Total Invested" v=${tot}/>
        <${Stat} l="Expected Returns" v=${ex}/>
        <${Stat} l="Active Investments" v=${mine.length} f=${n => Math.round(n)}/>
        <${Stat} l="Total Earnings" v=${ex * 0.25}/>
      </div>
      <div class="grid" style="margin-top:16px">
        <div class="card">
          <h3>Investment performance</h3>
          <${Bars} data=${mine.map((i, k) => ['#' + (k + 1), i.amt])}/>
        </div>
        <div class="card">
          <h3>Portfolio by risk</h3>
          <${Bars} data=${dist}/>
        </div>
      </div>
      <div class="card" style="margin-top:16px">
        <h3>Available loan opportunities</h3>
        <${Tbl}
          head=${['Purpose', 'Rate', 'Risk', '']}
          rows=${S.loans.filter(l => l.status === 'open').slice(0, 4).map(l => [
            l.purpose,
            l.rate + '%',
            html`<span class=${'badge ' + rc[l.risk]}>${l.risk}</span>`,
            html`<button class="btn sm" onClick=${() => go('loan-' + l.id)}>View</button>`
          ])}
        />
      </div>
      <div class="card" style="margin-top:16px">
        <h3>Recent investments</h3>
        <${Tbl} head=${['Loan', 'Amount', 'Rate', 'Status']} rows=${mine.map(i => {
          const l = ln(i) || {};
          return [l.purpose, inr(i.amt), l.rate + '%', html`<span class="badge ok">${l.status}</span>`];
        })}/>
      </div>
    </div>
  `;
}

function Repay({ u, S, A, say }) {
  const l = S.loans.find(x => x.owner === u.id && x.status === 'active');
  if (!l) return html`<div class="wrap sec"><h2>Repayments</h2><p class="mut">No active loan yet. A loan becomes active once it is approved and fully funded.</p></div>`;

  const m = emi(l.amt, l.rate, l.n);
  const pay = () => {
    if (l.paid >= l.n) return;
    A.pay(l, u, m)
      .then(() => say('Simulated payment recorded'))
      .catch(er => say(er.message));
  };

  const rows = Array.from({ length: l.n }, (_, i) => [
    i + 1,
    inr(m),
    html`<span class=${'badge ' + (i < l.paid ? 'ok' : i === l.paid ? 'wa' : '')}>${i < l.paid ? 'Paid' : i === l.paid ? 'Upcoming' : 'Scheduled'}</span>`
  ]);

  return html`
    <div class="wrap sec">
      <div class="row" style="justify-content:space-between">
        <h2>Repayments</h2>
        <button class="btn" disabled=${l.paid >= l.n} onClick=${pay}>Make Payment (simulated)</button>
      </div>
      <div class="grid">
        <${Stat} l="Upcoming EMI" v=${m}/>
        <${Stat} l="Total Repaid" v=${m * l.paid}/>
        <${Stat} l="Outstanding Balance" v=${m * (l.n - l.paid)}/>
      </div>
      <div class="card" style="margin-top:16px">
        <h3>Monthly repayment</h3>
        <${Bars} data=${Array.from({ length: Math.min(l.n, 12) }, (_, i) => ['M' + (i + 1), m])}/>
      </div>
      <div class="card" style="margin-top:16px">
        <h3>Schedule</h3>
        <${Tbl} head=${['Month', 'EMI', 'Status']} rows=${rows}/>
      </div>
    </div>
  `;
}

function Admin({ S, A, say }) {
  const dec = (l, s) => {
    A.decide(l, s)
      .then(() => A.note(l.owner, 'Your ' + inr(l.amt) + ' application was ' + (s === 'open' ? 'approved' : 'rejected')))
      .then(() => say('Application ' + (s === 'open' ? 'approved' : 'rejected')))
      .catch(er => say(er.message));
  };

  const us = S.users;
  const pend = S.loans.filter(l => l.status === 'pending');

  return html`
    <div class="wrap sec">
      <div class="row" style="justify-content:space-between">
        <h2>Admin dashboard</h2>
        ${fbOn && html`<button class="btn g sm" onClick=${() => A.seed().then(() => say('Demo loans added')).catch(er => say(er.message))}>Load demo loans</button>`}
      </div>
      <div class="grid">
        <${Stat} l="Total Users" v=${us.length} f=${n => Math.round(n)}/>
        <${Stat} l="Borrowers" v=${us.filter(x => x.role === 'borrower').length} f=${n => Math.round(n)}/>
        <${Stat} l="Lenders" v=${us.filter(x => x.role === 'lender').length} f=${n => Math.round(n)}/>
        <${Stat} l="Total Loans" v=${S.loans.length} f=${n => Math.round(n)}/>
        <${Stat} l="Pending" v=${pend.length} f=${n => Math.round(n)}/>
        <${Stat} l="Transactions" v=${S.txs.length} f=${n => Math.round(n)}/>
      </div>
      <div class="card" style="margin-top:16px">
        <h3>Loan verification</h3>
        <${Tbl}
          head=${['Borrower', 'Amount', 'Rate', 'Purpose', 'Status', 'Action']}
          rows=${S.loans.map(l => [
            l.who,
            inr(l.amt),
            l.rate + '%',
            l.purpose,
            html`<span class=${'badge ' + sc[l.status]}>${l.status}</span>`,
            l.status === 'pending'
              ? html`<div class="row"><button class="btn sm" onClick=${() => dec(l, 'open')}>Approve</button><button class="btn sm r" onClick=${() => dec(l, 'rejected')}>Reject</button></div>`
              : '—'
          ])}
        />
      </div>
      <div class="grid" style="margin-top:16px">
        <div class="card">
          <h3>Users</h3>
          <${Tbl} head=${['Name', 'Email', 'Role']} rows=${us.map(x => [x.name, x.email, html`<span class="badge">${x.role}</span>`])}/>
        </div>
        <div class="card">
          <h3>Reports</h3>
          <${Bars} data=${S.loans.map((l, i) => ['#' + (i + 1), l.amt])}/>
        </div>
      </div>
      <div class="card" style="margin-top:16px">
        <h3>Transactions</h3>
        <${Tbl} head=${['Date', 'User', 'Type', 'Amount']} rows=${S.txs.map(t => [t.d, (us.find(x => x.id === t.user) || {}).name, t.t, inr(t.amt)])}/>
      </div>
    </div>
  `;
}

ReactDOM.createRoot(document.getElementById('root')).render(html`<${App}/>`);
