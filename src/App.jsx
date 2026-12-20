import { useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import CoachFoodCard from './components/CoachFoodCard';
import { LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, ReferenceLine } from 'recharts';
import './App.css';
import './AppShell.css';
import Dashboard from './dashboard/Dashboard';
import Icon from './components/Icon';
import { dateLocale } from './dates';
import FoodThumb, { PhotoCredit } from './components/FoodThumb';
import AccountData from './components/AccountData';
import { ConvertedNumberInput, UnitsToggle } from './components/UnitInputs';
import { isMetric, lbToKg, kgToLb, inToCm, cmToIn, weightIn, weightUnit, fmtWeight, fmtHeight, ftInFromInches, lengthUnit, toInches, defaultUnits, weightRangeText } from './units';

const API = import.meta.env.REACT_APP_API_URL || 'http://localhost:8080/api';

// Calendar dates in the user's LOCAL time zone (YYYY-MM-DD).
// Using UTC here made the app's "day" end at 7 pm in Chicago.
const toLocalISO = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseLocalISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
// "2026-10-27" -> "Oct 27". new Date("2026-10-27") is UTC midnight, which showed the
// PREVIOUS day everywhere in the US; parse it as a local calendar date instead.
const shortDate = (iso) => iso ? parseLocalISO(String(iso).slice(0, 10)).toLocaleDateString(dateLocale(), { month: 'short', day: 'numeric' }) : '';

// ─────────────────────────────────────────────────────────────
// Admin dashboard (owner only). Shows totals only, never one person's data;
// the server enforces who can see it, this component just draws it.
// ─────────────────────────────────────────────────────────────
const ADMIN_LOG_LABELS = {
  food_logs: 'Food', water_logs: 'Water', weight_logs: 'Weight', exercise_logs: 'Exercise',
  sleep_logs: 'Sleep', mood_logs: 'Mood', supplement_logs: 'Supplements', body_fat_logs: 'Body fat',
};
const fmtBytes = (b) => (b == null ? '-' : b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);
const fmtUptime = (s) => {
  if (s == null) return '-';
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`;
};
const shortDay = (iso) => { const [, m, d] = iso.split('-'); return `${Number(m)}/${Number(d)}`; };

function AdminTile({ label, value, sub }) {
  return (
    <div className="admin-tile">
      <div className="admin-tile-label">{label}</div>
      <div className="admin-tile-value">{value}</div>
      {sub && <div className="admin-tile-sub">{sub}</div>}
    </div>
  );
}

function AdminDashboard({ stats, loading, error, onRefresh }) {
  if (!stats) {
    return (
      <div className="tab-content">
        <div className="progress-card">{loading ? 'Loading admin stats…' : (error || 'No data yet.')}</div>
      </div>
    );
  }
  const u = stats.users || {};
  const usage = stats.usageSinceRestart || {};
  const sys = stats.system || {};
  const days = (stats.signupsByDay || []).map((d, i) => {
    const row = { day: shortDay(d.date), signups: d.count, logs: 0 };
    Object.keys(stats.logsByDay || {}).forEach(t => { row.logs += stats.logsByDay[t][i]?.count || 0; });
    return row;
  });
  const dbPct = sys.databaseFreeLimitBytes ? Math.round((sys.databaseBytes / sys.databaseFreeLimitBytes) * 100) : null;
  const heapPct = sys.heapMaxBytes ? Math.round((sys.heapUsedBytes / sys.heapMaxBytes) * 100) : null;
  const totals = stats.logTotals || {};

  return (
    <div className="tab-content">
      <div className="admin-head">
        <div>
          <h2 className="admin-title">Admin dashboard</h2>
          <p className="tab-sub-label">Totals only. No names, emails or individual logs are shown here.</p>
        </div>
        <button type="button" className="admin-refresh" onClick={onRefresh} disabled={loading}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      {error && <div className="form-error" role="alert">{error}</div>}

      <div className="admin-grid">
        <AdminTile label="Total users" value={u.total ?? 0} sub={`${u.newLast7Days ?? 0} new this week`} />
        <AdminTile label="Active today" value={u.activeToday ?? 0} sub="logged anything" />
        <AdminTile label="Active 7 days" value={u.activeLast7Days ?? 0} sub={`${u.activeLast30Days ?? 0} in 30 days`} />
        <AdminTile label="New in 30 days" value={u.newLast30Days ?? 0} sub="sign-ups" />
      </div>

      <div className="progress-card">
        <h3>Last 30 days</h3>
        <p className="tab-sub-label"><span style={{ color: '#5B4FD4' }}>●</span> Entries logged &nbsp; <span style={{ color: '#1D9E75' }}>●</span> Sign-ups</p>
        <div style={{ width: '100%', height: 220 }}>
          <ResponsiveContainer>
            <AreaChart data={days} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} interval={4} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip contentStyle={{ background: 'var(--color-surface-raised)', border: '1px solid var(--color-border)', borderRadius: 8, color: 'var(--color-ink)' }} />
              <Area type="monotone" dataKey="logs" name="Entries logged" stroke="#5B4FD4" fill="#5B4FD4" fillOpacity={0.15} />
              <Area type="monotone" dataKey="signups" name="Sign-ups" stroke="#1D9E75" fill="#1D9E75" fillOpacity={0.2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="admin-two">
        <div className="progress-card">
          <h3>Entries by type (all time)</h3>
          <div className="admin-list">
            {Object.keys(ADMIN_LOG_LABELS).map(t => (
              <div key={t} className="admin-row"><span>{ADMIN_LOG_LABELS[t]}</span><strong>{totals[t] ?? 0}</strong></div>
            ))}
          </div>
        </div>
        <div className="progress-card">
          <h3>Popular foods</h3>
          {(stats.popularFoods || []).length === 0
            ? <p className="tab-sub-label">Appears once a food is logged by at least {stats.popularFoodsMinPeople} different people.</p>
            : <div className="admin-list">
                {stats.popularFoods.map(f => (
                  <div key={f.food} className="admin-row"><span className="admin-food">{f.food}</span><strong>{f.logs}</strong></div>
                ))}
              </div>}
        </div>
      </div>

      <div className="admin-two">
        <div className="progress-card">
          <h3>Usage since last restart</h3>
          <div className="admin-list">
            <div className="admin-row"><span>Food searches</span><strong>{usage.foodSearches ?? 0}</strong></div>
            <div className="admin-row"><span>Searches that failed</span><strong>{usage.foodSearchFailures ?? 0}</strong></div>
            <div className="admin-row"><span>AI coach messages</span><strong>{usage.coachMessages ?? 0}</strong></div>
            <div className="admin-row"><span>AI unavailable (built-in reply)</span><strong>{usage.coachFallbacks ?? 0}</strong></div>
          </div>
          <p className="tab-sub-label">Counts reset when the server restarts or redeploys.</p>
        </div>
        <div className="progress-card">
          <h3>System</h3>
          <div className="admin-list">
            <div className="admin-row"><span>Database size</span><strong>{fmtBytes(sys.databaseBytes)}{dbPct != null ? ` (${dbPct}% of free plan)` : ''}</strong></div>
            <div className="admin-row"><span>Server memory</span><strong>{fmtBytes(sys.heapUsedBytes)} / {fmtBytes(sys.heapMaxBytes)}{heapPct != null ? ` (${heapPct}%)` : ''}</strong></div>
            <div className="admin-row"><span>Up since restart</span><strong>{fmtUptime(sys.uptimeSeconds)}</strong></div>
            <div className="admin-row"><span>Java</span><strong>{sys.javaVersion || '-'}</strong></div>
          </div>
          {dbPct != null && dbPct >= 80 && <div className="form-error">Database is above 80% of Neon's free storage. Time to upgrade.</div>}
        </div>
      </div>
    </div>
  );
}

// Branded foods share a photo per barcode, everything else per name.
const photoKey = (food) => (food.upc ? `upc:${food.upc}` : food.name);
// USDA foods have an fdcId; Open Food Facts foods have id "off:<barcode>".
const resultKey = (food) => food.fdcId ?? food.id ?? `${food.name}|${food.brand || ''}`;

function App() {
  const [token, setToken] = useState(localStorage.getItem('token'));
  const [currentUser, setCurrentUser] = useState(localStorage.getItem('userName'));
  const [authMode, setAuthMode] = useState('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authMessage, setAuthMessage] = useState('');
  const [agreedPrivacy, setAgreedPrivacy] = useState(false);
  // Sign-up is two steps: account details, then "about you" (needed for accurate goals).
  const [regStep, setRegStep] = useState(1);
  const [foodLogs, setFoodLogs] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  // Food photos by key (see photoKey), loaded from our server after results show.
  const [foodPhotos, setFoodPhotos] = useState({});
  const photoAsked = useRef(new Set());
  // Portion picker for a chosen search result: { food, portionIdx, qty }
  const [picked, setPicked] = useState(null);
  const [message, setMessage] = useState('');
  const [activeTab, setActiveTab] = useState('dashboard');
  // Water is saved to the account (one 8 oz entry per glass) for the selected day.
  const [water, setWater] = useState(0);
  const [waterLogs, setWaterLogs] = useState([]);
  // Water taps update the screen at once; a background loop makes the server match.
  const waterWanted = useRef(null);     // the count the user asked for, while saving
  const waterSaving = useRef(false);
  const waterLogsRef = useRef([]);
  useEffect(() => { waterLogsRef.current = waterLogs; }, [waterLogs]);
  const viewedDate = useRef(null);
  const [mealType, setMealType] = useState('breakfast');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [resetStep, setResetStep] = useState(1);
  const [selectedDate, setSelectedDate] = useState(toLocalISO());
  const [streak, setStreak] = useState(0);
  const [weightLbs, setWeightLbs] = useState('');
  const [weightLogs, setWeightLogs] = useState([]);
  const [waistInches, setWaistInches] = useState('');
  const [neckInches, setNeckInches] = useState('');
  const [hipInches, setHipInches] = useState('');
  const [bodyFatLogs, setBodyFatLogs] = useState([]);
  const [exerciseLogs, setExerciseLogs] = useState([]);
  const [exerciseName, setExerciseName] = useState('');
  const [exerciseDuration, setExerciseDuration] = useState('');
  const [exerciseCategory, setExerciseCategory] = useState('cardio');
  const [totalBurned, setTotalBurned] = useState(0);
  const [dailyHistory, setDailyHistory] = useState([]);
  const [aiMessage, setAiMessage] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  // True when a coach reply has taken over 6 seconds, so we can say the server may be waking up.
  const [coachSlow, setCoachSlow] = useState(false);
  // Which coach answered last: 'unknown' (nothing asked yet), 'gemini' (real AI), or 'basic' (built-in tips while the AI is unavailable).
  const [coachSource, setCoachSource] = useState('unknown');
  const [chatHistory, setChatHistory] = useState([]);
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('darkMode') === 'true');

  const [profile, setProfile] = useState(() => {
    const saved = localStorage.getItem('profile');
    return saved ? { units: defaultUnits(), ...JSON.parse(saved) } : {
      age: 25, weightLbs: 170, heightFeet: 5, heightInches: 10,
      sex: 'male', activity: 'moderate', goal: 'maintain', units: defaultUnits()
    };
  });
  const [profileSaved, setProfileSaved] = useState(false);
  // --- Supplement Tracker ---
  const [supplementLogs, setSupplementLogs] = useState([]);
  // Admin dashboard (only shown when the server says this account is an admin)
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminStats, setAdminStats] = useState(null);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [suppName, setSuppName] = useState('');
  const [suppDosage, setSuppDosage] = useState('');
  const [suppUnit, setSuppUnit] = useState('mg');
  const [suppTime, setSuppTime] = useState('morning');
  const [suppMsg, setSuppMsg] = useState('');

  // --- Sleep Tracker ---
  const [sleepLogs, setSleepLogs] = useState([]);
  const [sleepHours, setSleepHours] = useState('');
  const [sleepQuality, setSleepQuality] = useState('good');
  const [sleepBedtime, setSleepBedtime] = useState('');
  const [sleepWakeTime, setSleepWakeTime] = useState('');
  const [sleepNotes, setSleepNotes] = useState('');
  const [sleepMsg, setSleepMsg] = useState('');

  // --- Mood Tracker ---
  const [moodLogs, setMoodLogs] = useState([]);
  const [moodScore, setMoodScore] = useState(5);
  const [moodEnergy, setMoodEnergy] = useState('medium');
  const [moodStress, setMoodStress] = useState('low');
  const [moodNotes, setMoodNotes] = useState('');
  const [moodMsg, setMoodMsg] = useState('');

  // --- Custom Food ---
  const [customFoods, setCustomFoods] = useState([]);
  // Worldwide (Open Food Facts) search for the last query: 'idle' | 'loading' | 'done'
  const [worldState, setWorldState] = useState('idle');
  const [lastQuery, setLastQuery] = useState('');
  const [customFoodName, setCustomFoodName] = useState('');
  const [customFoodCal, setCustomFoodCal] = useState('');
  const [customFoodProtein, setCustomFoodProtein] = useState('');
  const [customFoodCarbs, setCustomFoodCarbs] = useState('');
  const [customFoodFat, setCustomFoodFat] = useState('');
  const [customFoodServing, setCustomFoodServing] = useState('100');
  const [customFoodUnit, setCustomFoodUnit] = useState('g');
  const [customFoodMsg, setCustomFoodMsg] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);

  // --- Notifications ---
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [chartRange, setChartRange] = useState('7D');

  // If the server rejects our saved login (expired, or the signing key was rotated),
  // clear it and show the sign-in screen instead of a dashboard where every request
  // silently fails. Only reacts to our own API, and never to the login/register calls.
  useEffect(() => {
    const id = axios.interceptors.response.use(
      res => res,
      err => {
        const status = err.response?.status;
        const url = err.config?.url || '';
        const sentToken = !!err.config?.headers?.Authorization;
        if ((status === 401 || status === 403) && sentToken && url.startsWith(API) && !url.includes('/auth/')) {
          localStorage.removeItem('token');
          localStorage.removeItem('userName');
          setToken(null);
          setCurrentUser(null);
          setAuthMessage('Your session expired. Please sign in again.');
        }
        return Promise.reject(err);
      }
    );
    return () => axios.interceptors.response.eject(id);
  }, []);

  const calculateDailyGoal = (p) => {
    const weightKg = p.weightLbs * 0.453592;
    const heightCm = (p.heightFeet * 30.48) + (p.heightInches * 2.54);
    let bmr = p.sex === 'male'
      ? 10 * weightKg + 6.25 * heightCm - 5 * p.age + 5
      : 10 * weightKg + 6.25 * heightCm - 5 * p.age - 161;
    const activityMultipliers = {
      sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, veryactive: 1.9
    };
    let tdee = bmr * (activityMultipliers[p.activity] || 1.55);
    if (p.goal === 'lose') tdee -= 500;
    if (p.goal === 'gain') tdee += 500;
    // Never set a target below commonly recommended minimums without medical supervision.
    const floor = p.sex === 'female' ? 1200 : 1500;
    return Math.round(Math.max(tdee, floor));
  };

  const dailyGoal = calculateDailyGoal(profile);
  const heightInchesTotal = profile.heightFeet * 12 + profile.heightInches;

  // One request for everything the app shows on open (was 12). If the server is older
  // than this app (a deploy in progress) or a part failed, those parts load one by one.
  const loadEverythingSeparately = (parts) => {
    const all = !parts;
    const want = (k) => all || parts.includes(k);
    if (want('foodLogs')) fetchFoodLogs(selectedDate);
    if (want('streak')) fetchStreak();
    if (want('weightLogs')) fetchWeightLogs();
    if (want('bodyFatLogs')) fetchBodyFatLogs();
    if (want('exerciseLogs')) fetchExerciseLogs(selectedDate);
    if (want('history')) fetchDailyHistory();
    if (want('waterLogs')) fetchWater(selectedDate);
    if (want('profile')) fetchProfile();
    if (want('supplementLogs')) fetchSupplements();
    if (want('sleepLogs')) fetchSleep();
    if (want('moodLogs')) fetchMood();
    if (want('customFoods')) fetchCustomFoods();
  };

  const fetchDashboard = async (date) => {
    let d;
    try {
      const res = await axios.get(`${API}/dashboard`, {
        params: { date, today: toLocalISO() }, headers: { Authorization: `Bearer ${token}` }
      });
      d = res.data;
    } catch (err) {
      if (err.response?.status === 401 || err.response?.status === 403) return;   // signed out elsewhere
      loadEverythingSeparately();
      fetchAdminStats();
      return;
    }
    if (Array.isArray(d.foodLogs)) setFoodLogs(d.foodLogs);
    if (typeof d.streak === 'number') setStreak(d.streak);
    if (Array.isArray(d.history)) setDailyHistory(d.history);
    if (Array.isArray(d.exerciseLogs)) {
      setExerciseLogs(d.exerciseLogs);
      setTotalBurned(d.exerciseLogs.reduce((sum, e) => sum + e.caloriesBurned, 0));
    }
    if (Array.isArray(d.weightLogs)) setWeightLogs(d.weightLogs);
    if (Array.isArray(d.bodyFatLogs)) setBodyFatLogs(d.bodyFatLogs);
    if (Array.isArray(d.sleepLogs)) setSleepLogs(d.sleepLogs);
    if (Array.isArray(d.moodLogs)) setMoodLogs(d.moodLogs);
    if (Array.isArray(d.supplementLogs)) setSupplementLogs(d.supplementLogs);
    if (Array.isArray(d.customFoods)) setCustomFoods(d.customFoods);
    if (d.profile) applyProfile(d.profile);
    let legacyWater = false;
    try { legacyWater = !!localStorage.getItem('waterLog'); } catch { /* storage blocked */ }
    if (Array.isArray(d.waterLogs) && !legacyWater) {
      setWaterLogs(d.waterLogs);
      setWater(Math.round(d.waterLogs.reduce((sum, w) => sum + (w.amountOz || 0), 0) / 8));
    } else {
      fetchWater(date);   // also moves an old browser-only water count to the account
    }
    if (Array.isArray(d.failed) && d.failed.length) loadEverythingSeparately(d.failed);
    if (d.admin === true) fetchAdminStats();
  };

  useEffect(() => {
    if (token) {
      fetchDashboard(selectedDate);
    }
  }, [token]); // eslint-disable-line

  useEffect(() => {
    if (darkMode) {
      document.body.classList.add('dark');
    } else {
      document.body.classList.remove('dark');
    }
    localStorage.setItem('darkMode', darkMode);
  }, [darkMode]);


  // Helper: extract user ID from the JWT token payload
  const getUserIdFromToken = (jwt) => {
    try {
      const payload = JSON.parse(atob(jwt.split('.')[1]));
      return payload.userId || payload.id || payload.sub || null;
    } catch (e) {
      console.log('Could not decode token:', e);
      return null;
    }
  };

  // PUSH NOTIFICATIONS - subscribe on login
  useEffect(() => {
    if (!token) return;

    const subscribeToPush = async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
      // Never prompt on login: browsers penalize unprompted permission requests and users
      // deny them. We only subscribe once the user has turned reminders on themselves.
      if (Notification.permission !== 'granted') return;
      if (!import.meta.env.REACT_APP_VAPID_KEY) return;

      const userId = getUserIdFromToken(token);
      if (!userId) {
        console.log('Could not determine user ID from token — push subscription skipped.');
        return;
      }

      try {
        const registration = await navigator.serviceWorker.ready;
        const existing = await registration.pushManager.getSubscription();
        const subscription = existing || await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(
            import.meta.env.REACT_APP_VAPID_KEY || ''
          ),
        });

        await axios.post(`${API}/push/subscribe`, {
          userId: userId,
          endpoint: subscription.endpoint,
          p256dh: subscription.toJSON().keys.p256dh,
          auth: subscription.toJSON().keys.auth,
        }, { headers: { Authorization: `Bearer ${token}` } });

        console.log('Push subscription saved for user', userId);
      } catch (err) {
        console.log('Push subscription failed:', err);
      }
    };

    subscribeToPush();
  }, [token]);
  // MEAL REMINDERS
  useEffect(() => {
    if (!token) return;

    if (!('Notification' in window)) return;

    // At most one reminder per meal per day (this used to repeat every 30 minutes and on
    // every food log during the reminder hour).
    const notifyOnce = (key, title, body) => {
      const k = `lifeos-reminded-${toLocalISO()}-${key}`;
      try { if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); } catch { /* ignore */ }
      new Notification(title, { body, icon: '/favicon.ico' });
    };

    const checkAndNotify = () => {
      if (Notification.permission !== 'granted') return;
      if (selectedDate !== toLocalISO()) return;   // only judge today's logs
      const hour = new Date().getHours();
      const hasBreakfast = foodLogs.some(f => f.mealType === 'breakfast');
      const hasLunch = foodLogs.some(f => f.mealType === 'lunch');
      const hasDinner = foodLogs.some(f => f.mealType === 'dinner');

      const first = currentUser?.split(' ')[0] || 'there';
      if (hour >= 8 && hour < 10 && !hasBreakfast) {
        notifyOnce('breakfast', '🌅 LifeOS: breakfast time', `Good morning ${first}! Don't forget to log your breakfast.`);
      }
      if (hour >= 12 && hour < 14 && !hasLunch) {
        notifyOnce('lunch', '☀️ LifeOS: lunch time', `Hey ${first}! Log your lunch to stay on track.`);
      }
      if (hour >= 18 && hour < 20 && !hasDinner) {
        notifyOnce('dinner', '🌙 LifeOS: dinner time', `${first}, don't forget to log dinner. Keep your streak alive! 🔥`);
      }
    };

    const interval = setInterval(checkAndNotify, 30 * 60 * 1000);
    checkAndNotify();
    return () => clearInterval(interval);
  }, [token, foodLogs]); // eslint-disable-line

  const fetchFoodLogs = async (date) => {
    try {
      const res = await axios.get(`${API}/foodlogs?date=${date}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setFoodLogs(res.data);
    } catch (err) { console.log(err); }
  };

  const fetchStreak = async () => {
    try {
      const res = await axios.get(`${API}/foodlogs/streak?date=${toLocalISO()}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setStreak(res.data.streak);
    } catch (err) { console.log(err); }
  };

  const fetchWeightLogs = async () => {
    try {
      const res = await axios.get(`${API}/weight`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setWeightLogs(res.data);
    } catch (err) { console.log(err); }
  };

  const fetchBodyFatLogs = async () => {
    try {
      const res = await axios.get(`${API}/bodyfat`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setBodyFatLogs(res.data);
    } catch (err) { console.log(err); }
  };

  const fetchExerciseLogs = async (date) => {
    try {
      const res = await axios.get(`${API}/exercise?date=${date}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setExerciseLogs(res.data);
      const burned = res.data.reduce((sum, e) => sum + e.caloriesBurned, 0);
      setTotalBurned(burned);
    } catch (err) { console.log(err); }
  };

  const fetchDailyHistory = async () => {
    try {
      const res = await axios.get(`${API}/foodlogs/history?days=90&end=${toLocalISO()}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setDailyHistory(res.data);
    } catch (err) { console.log(err); }
  };

  const logWeight = async () => {
    if (!weightLbs) return;
    const typed = parseFloat(weightLbs);   // in the user's units
    const lbs = isMetric(profile.units) ? kgToLb(typed) : typed;
    try {
      await axios.post(`${API}/weight`, {
        weightLbs: Math.round(lbs * 10) / 10, date: toLocalISO()
      }, { headers: { Authorization: `Bearer ${token}` } });
      setWeightLbs('');
      fetchWeightLogs();
      fetchProfile();   // the server updates the profile weight, which drives your goals
    } catch { setMessage(`❌ Enter a weight ${weightRangeText(profile.units)}.`); }
  };

  const deleteWeight = async (id) => {
    try {
      await axios.delete(`${API}/weight/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchWeightLogs();
    } catch (err) { console.log(err); }
  };

  const [bodyFatError, setBodyFatError] = useState('');
  const logBodyFat = async () => {
    setBodyFatError('');
    if (!waistInches || !neckInches || (profile.sex === 'female' && !hipInches)) {
      setBodyFatError(profile.sex === 'female' ? 'Enter waist, neck and hip measurements.' : 'Enter waist and neck measurements.');
      return;
    }
    try {
      await axios.post(`${API}/bodyfat`, {
        sex: profile.sex,
        heightInches: heightInchesTotal,
        waistInches: toInches(parseFloat(waistInches), profile.units),
        neckInches: toInches(parseFloat(neckInches), profile.units),
        hipInches: profile.sex === 'female' ? toInches(parseFloat(hipInches), profile.units) : null,
        date: toLocalISO(),
      }, { headers: { Authorization: `Bearer ${token}` } });
      setWaistInches(''); setNeckInches(''); setHipInches('');
      fetchBodyFatLogs();
    } catch (err) {
      setBodyFatError(err.response?.data?.error || 'Could not calculate body fat. Check your measurements.');
    }
  };

  const deleteBodyFat = async (id) => {
    try {
      await axios.delete(`${API}/bodyfat/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchBodyFatLogs();
    } catch (err) { console.log(err); }
  };

  const getBodyFatCategory = (pct, sex) => {
    if (sex === 'female') {
      if (pct < 14) return 'Essential Fat';
      if (pct < 21) return 'Athletic';
      if (pct < 25) return 'Fit';
      if (pct < 32) return 'Average';
      return 'Above Average';
    }
    if (pct < 6) return 'Essential Fat';
    if (pct < 14) return 'Athletic';
    if (pct < 18) return 'Fit';
    if (pct < 25) return 'Average';
    return 'Above Average';
  };

  const logExercise = async () => {
    if (!exerciseName || !exerciseDuration) return;
    const MET_VALUES = {
      cardio: 8, strength: 5, hiit: 10,
      yoga: 3, cycling: 7, swimming: 8,
      running: 9, walking: 4, sports: 7
    };
    const met = MET_VALUES[exerciseCategory] || 6;
    const weightKg = profile.weightLbs * 0.453592;
    const calories = Math.round((met * weightKg * parseInt(exerciseDuration)) / 60);
    try {
      const res = await axios.post(`${API}/exercise`, {
        exerciseName,
        durationMinutes: parseInt(exerciseDuration),
        caloriesBurned: calories,
        category: exerciseCategory,
        date: selectedDate,
      }, { headers: { Authorization: `Bearer ${token}` } });
      setExerciseName('');
      setExerciseDuration('');
      if (res.data && res.data.id != null) {
        setExerciseLogs(prev => [...prev, res.data]);
        setTotalBurned(prev => prev + (res.data.caloriesBurned || 0));
      } else {
        fetchExerciseLogs(selectedDate);
      }
    } catch { setMessage('❌ Could not save that activity. Please try again.'); }
  };

  const deleteExercise = async (id) => {
    const removed = exerciseLogs.find(e => e.id === id);
    setExerciseLogs(prev => prev.filter(e => e.id !== id));
    if (removed) setTotalBurned(prev => Math.max(0, prev - (removed.caloriesBurned || 0)));
    try {
      await axios.delete(`${API}/exercise/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch {
      fetchExerciseLogs(selectedDate);   // put back whatever the server still has
      setMessage('❌ Could not delete that activity. Please try again.');
    }
  };

  const defaultMealForNow = () => {
    const h = new Date().getHours();
    return h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 21 ? 'dinner' : 'snack';
  };

  const updateProposal = (idx, patch) =>
    setChatHistory(prev => prev.map((m, i) => (i === idx && m.proposal ? { ...m, proposal: { ...m.proposal, ...patch } } : m)));

  const toggleProposalItem = (idx, itemIdx) =>
    setChatHistory(prev => prev.map((m, i) => (i === idx && m.proposal
      ? { ...m, proposal: { ...m.proposal, items: m.proposal.items.map((it, k) => (k === itemIdx ? { ...it, removed: !it.removed } : it)) } }
      : m)));

  // Saves the confirmed foods through the same validated endpoint the Food tab uses.
  const logProposal = async (idx) => {
    const pr = chatHistory[idx] && chatHistory[idx].proposal;
    if (!pr || pr.status === 'saving' || pr.status === 'done') return;
    const keep = pr.items.filter(it => !it.removed);
    if (keep.length === 0) return;
    updateProposal(idx, { status: 'saving' });
    const day = toLocalISO();
    let failed = 0;
    for (const it of keep) {
      try {
        await axios.post(`${API}/foodlogs`, {
          foodName: it.name, calories: it.calories, protein: it.protein, carbs: it.carbs, fat: it.fat,
          mealType: pr.meal, date: day,
          fdcId: it.fdcId, servingLabel: it.servingLabel, quantity: it.quantity, grams: it.grams,
        }, { headers: { Authorization: `Bearer ${token}` } });
      } catch {
        failed += 1;
      }
    }
    fetchFoodLogs(selectedDate); fetchStreak(); fetchDailyHistory();
    updateProposal(idx, { status: failed ? 'error' : 'done', failed });
  };

  const askAiCoach = async (override) => {
    // Accept text directly so callers don't race setState (onClick passes an event, ignore it).
    const userMsg = (typeof override === 'string' ? override : aiMessage).trim();
    if (!userMsg || aiLoading) return;
    setAiLoading(true);
    setCoachSlow(false);
    const slowTimer = setTimeout(() => setCoachSlow(true), 6000);
    setAiMessage('');
    const newHistory = [...chatHistory, { role: 'user', text: userMsg }];
    setChatHistory(newHistory);

    try {
      const res = await axios.post(`${API}/ai/chat`, {
        message: userMsg,
        // The server reads logged food/workouts/sleep/mood/weight from the database itself.
        // We only send settings that still live in this browser, plus today's water count.
        date: selectedDate,
        profile: {
          age: profile.age, sex: profile.sex, weightLbs: profile.weightLbs,
          heightFeet: profile.heightFeet, heightInches: profile.heightInches,
          goal: profile.goal, activity: profile.activity, units: profile.units,
          dailyGoal, proteinGoal, waterGlasses: water,
        },
        // Prior turns only (the backend appends `message` itself); capped to bound token cost.
        history: chatHistory.slice(-10).map(t => ({ role: t.role, text: String(t.text || '').slice(0, 2000) }))
      }, { headers: { Authorization: `Bearer ${token}` } });
      const aiReply = res.data && res.data.response;
      setCoachSource(aiReply ? 'gemini' : 'basic');
      const reply = aiReply || generateSmartFallback(userMsg);
      // Foods the coach found in "I ate ..." messages. Nothing is saved until the person taps Log it.
      const found = res.data && res.data.foodProposal;
      const proposal = found && Array.isArray(found.items) && found.items.length > 0
        ? { items: found.items.slice(0, 5).map(it => ({ ...it, removed: false })),
            notFound: Array.isArray(found.notFound) ? found.notFound.slice(0, 5) : [],
            meal: found.items[0].meal || defaultMealForNow(), status: null }
        : (found && Array.isArray(found.notFound) && found.notFound.length > 0
            ? { items: [], notFound: found.notFound.slice(0, 5), meal: defaultMealForNow(), status: 'none' }
            : null);
      setChatHistory([...newHistory, { role: 'ai', text: reply, ...(proposal ? { proposal } : {}) }]);
    } catch {
      // The server answers 503 when Gemini is unavailable; the built-in coach covers it and we say so honestly.
      setCoachSource('basic');
      setChatHistory([...newHistory, { role: 'ai', text: generateSmartFallback(userMsg) }]);
    }
    clearTimeout(slowTimer);
    setCoachSlow(false);
    setAiLoading(false);
  };

  const generateSmartFallback = (userMsg) => {
    const msg = userMsg.toLowerCase();
    const firstName = currentUser?.split(' ')[0] || 'champ';
    const hour = new Date().getHours();

    // Casual messages get a human reply first, whatever the day's food log looks like.
    const text = msg.replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim();
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    if (/^(hi|hey|hello|yo|sup|hola|good (morning|afternoon|evening))( there| coach)?$/.test(text))
      return pick([`Hey ${firstName}! Good to see you. What's on your mind?`, `Hey! How's your day going so far?`, `Hi ${firstName}! What can I help you with today?`]);
    if (/(how is it going|how's it going|hows it going|how are you|how r u|what's up|whats up|how have you been|how's your day|hows your day)/.test(text))
      return pick([`Doing well, thanks for asking! How about you, how's your day going?`, `All good on my end. How are you feeling today?`, `Pretty good! What's going on with you today?`]);
    if (/^(thanks|thank you|thx|ty|cool|ok|okay|nice|great|awesome)( so much| coach)?$/.test(text))
      return pick([`Anytime! Let me know if you want to dig into anything else.`, `You got it. I'm here if you need me.`]);
    if (/(who are you|what are you|what can you do)/.test(text))
      return `I'm the AI Coach in LifeOS Health. I can chat, answer questions, and help you make sense of your food, workouts and progress. Right now I'm in basic mode, so my answers are simpler than usual.`;

    if (totalCalories === 0) {
      const responses = [
        `${firstName}, I don't see any food logged today yet. Have you eaten? If so, add it and I can give you better advice.`,
        `Nothing logged today so far. Are you fasting, or just haven't logged yet? Either is fine, I just want to give you advice that fits.`,
        `No food logged yet today. If you've eaten, add it when you can. If you haven't, make sure you get a proper meal in.`,
      ];
      return responses[Math.floor(Math.random() * responses.length)];
    }
    if (msg.includes('eat') || msg.includes('food') || msg.includes('dinner') || msg.includes('lunch') || msg.includes('meal')) {
      const remaining = dailyGoal - totalCalories;
      const proteinLeft = proteinGoal - totalProtein;
      if (remaining > 600)
        return `You have ${remaining} calories left and ${proteinLeft.toFixed(0)}g protein to hit. Go for grilled chicken or salmon with rice and vegetables — high protein, balanced carbs, exactly what your numbers need.`;
      else if (remaining > 200)
        return `${remaining} calories left — a light meal will do it. Greek yogurt with fruit, or a protein shake with a banana. Don't overdo it this late.`;
      else
        return `You're only ${remaining} calories away from your goal ${firstName}. A small snack — handful of nuts or some fruit — and you're done for the day.`;
    }
    if (msg.includes('workout') || msg.includes('exercise') || msg.includes('train')) {
      if (totalBurned > 0)
        return `You've already burned ${totalBurned} calories today. Nice work. If you want more, a 20-30 min walk or light session is plenty — don't overtrain.`;
      return `No exercise logged yet today. Even a 30 minute walk burns 150-200 calories. Movement is non-negotiable ${firstName} — get it done.`;
    }
    if (msg.includes('protein')) {
      if (totalProtein >= proteinGoal)
        return `Protein goal crushed — ${totalProtein}g of ${proteinGoal}g. That's how you build and maintain muscle. Keep this up every day.`;
      return `You're at ${totalProtein}g of your ${proteinGoal}g protein goal. Need ${(proteinGoal - totalProtein).toFixed(0)}g more. Chicken breast, eggs, Greek yogurt or a protein shake. Pick one now.`;
    }
    if (msg.includes('track') || msg.includes('progress') || msg.includes('doing')) {
      const pct = Math.round((totalCalories / dailyGoal) * 100);
      if (pct < 30)
        return `${pct}% of your calorie goal with the day ${hour > 17 ? 'almost over' : 'still going'}. You need to eat more ${firstName}. Undereating tanks your metabolism.`;
      else if (pct > 100)
        return `You're over your calorie goal by ${totalCalories - dailyGoal} calories. No more eating tonight. Water and sleep — that's the plan.`;
      return `${pct}% of calories hit, protein at ${Math.round((totalProtein/proteinGoal)*100)}%, ${water}/8 glasses of water. ${streak > 0 ? `${streak} day streak alive.` : 'Start your streak today.'} ${pct > 80 ? 'Solid day.' : 'Still work to do.'}`;
    }
    if (msg.includes('weight') || msg.includes('lose') || msg.includes('fat'))
      return `Stay in your calorie deficit consistently — that's the only thing that works. Protein keeps you full and preserves muscle. Log everything, even the small stuff. Consistency over perfection.`;
    if (msg.includes('bmi'))
      return `Your BMI is ${bmi} — ${bmiLabel}. ${parseFloat(bmi) < 25 ? 'You\'re in a healthy range. Focus on body composition now — build muscle, reduce fat.' : 'Focus on gradual weight loss through consistent deficit. 0.5-1 lb per week is sustainable and healthy.'}`;
    const pct = Math.round((totalCalories / dailyGoal) * 100);
    return `${totalCalories} of ${dailyGoal} calories today — ${pct}% there. Protein at ${totalProtein}g/${proteinGoal}g. ${streak > 0 ? `${streak} day streak.` : ''} ${pct > 80 ? 'Strong day.' : 'Keep pushing.'}`;
  };

  const fetchWater = async (date) => {
    if (!token) return;
    try {
      const res = await axios.get(`${API}/water?date=${date}`, { headers: { Authorization: `Bearer ${token}` } });
      const logs = res.data || [];
      let count = Math.round(logs.reduce((sum, w) => sum + (w.amountOz || 0), 0) / 8);
      // One-time move of a count that older versions kept only in this browser.
      try {
        const legacy = JSON.parse(localStorage.getItem('waterLog') || 'null');
        localStorage.removeItem('waterLog');
        if (legacy && legacy.date === date && count === 0 && legacy.count > 0) {
          const n = Math.min(legacy.count, 20);
          for (let i = 0; i < n; i++) {
            await axios.post(`${API}/water`, { amountOz: 8, date }, { headers: { Authorization: `Bearer ${token}` } });
          }
          return fetchWater(date);
        }
      } catch { /* storage blocked: nothing to migrate */ }
      setWaterLogs(logs);
      setWater(count);
    } catch { /* keep showing the last known value */ }
  };

  // Accepts a number or an updater function, like setState. Shows the new count at
  // once (taps are never ignored) and saves in the background.
  const updateWater = (next) => {
    const current = waterWanted.current ?? water;
    const target = Math.max(0, Math.min(typeof next === 'function' ? next(current) : next, 20));
    if (target === current) return;
    waterWanted.current = target;
    setWater(target);
    saveWater(selectedDate);
  };

  const saveWater = async (date) => {
    if (waterSaving.current) return;          // the running loop will pick up the new target
    waterSaving.current = true;
    const headers = { Authorization: `Bearer ${token}` };
    let logs = [...waterLogsRef.current];
    const count = () => Math.round(logs.reduce((sum, w) => sum + (w.amountOz || 0), 0) / 8);
    try {
      while (waterWanted.current != null && count() !== waterWanted.current) {
        if (count() < waterWanted.current) {
          const res = await axios.post(`${API}/water`, { amountOz: 8, date }, { headers });
          logs = [...logs, res.data];
        } else {
          const newest = logs.reduce((a, b) => (b.id > a.id ? b : a));
          await axios.delete(`${API}/water/${newest.id}`, { headers });
          logs = logs.filter(w => w.id !== newest.id);
        }
      }
      if (viewedDate.current === date) setWaterLogs(logs);   // unless the user moved to another day
    } catch {
      setMessage('❌ Could not save water. Check your connection.');
      if (viewedDate.current === date) await fetchWater(date);   // show what the server really has
    }
    waterWanted.current = null;
    waterSaving.current = false;
  };

  useEffect(() => { viewedDate.current = selectedDate; }, [selectedDate]);

  const changeDate = (direction) => {
    const current = parseLocalISO(selectedDate);
    current.setDate(current.getDate() + direction);
    const newDate = toLocalISO(current);
    setSelectedDate(newDate);
    fetchFoodLogs(newDate);
    fetchExerciseLogs(newDate);
    fetchWater(newDate);
  };

  const goToToday = () => {
    const today = toLocalISO();
    setSelectedDate(today);
    fetchFoodLogs(today);
    fetchExerciseLogs(today);
    fetchWater(today);
  };

  // A tab left open past midnight kept showing (and telling the coach) yesterday's date.
  // If the user is viewing "today" when the day changes, move them to the new today.
  const knownToday = useRef(toLocalISO());
  useEffect(() => {
    const rollOver = () => {
      const now = toLocalISO();
      if (now === knownToday.current) return;
      const wasViewingToday = viewedDate.current === knownToday.current;
      knownToday.current = now;
      if (wasViewingToday) {
        setSelectedDate(now);
        fetchFoodLogs(now);
        fetchExerciseLogs(now);
        fetchWater(now);
      }
    };
    const timer = setInterval(rollOver, 60000);
    document.addEventListener('visibilitychange', rollOver);
    window.addEventListener('focus', rollOver);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', rollOver);
      window.removeEventListener('focus', rollOver);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const formatDateLabel = (dateStr) => {
    const today = toLocalISO();
    const yesterday = toLocalISO(new Date(Date.now() - 86400000));
    if (dateStr === today) return 'Today';
    if (dateStr === yesterday) return 'Yesterday';
    return parseLocalISO(dateStr).toLocaleDateString(dateLocale(), { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const continueRegistration = () => {
    setAuthMessage('');
    if (!authName.trim()) return setAuthMessage('❌ Please enter your name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authEmail.trim())) return setAuthMessage('❌ Please enter a valid email address.');
    if (authPassword.length < 8) return setAuthMessage('❌ Password must be at least 8 characters.');
    setRegStep(2);
  };

  const handleAuth = async () => {
    if (authMode === 'register' && regStep === 1) return continueRegistration();
    if (authMode === 'register' && !agreedPrivacy) {
      setAuthMessage('Please agree to the Privacy Policy to create your account.');
      return;
    }
    try {
      const url = authMode === 'login' ? `${API}/auth/login` : `${API}/auth/register`;
      const body = authMode === 'login'
        ? { email: authEmail.trim(), password: authPassword }
        : { name: authName.trim(), email: authEmail.trim(), password: authPassword,
            age: profile.age, weightLbs: profile.weightLbs,
            heightFeet: profile.heightFeet, heightInches: profile.heightInches,
            goal: profile.goal, activity: profile.activity, sex: profile.sex, units: profile.units };
      const res = await axios.post(url, body);
      localStorage.setItem('token', res.data.token);
      localStorage.setItem('userName', res.data.name);
      if (authMode === 'register') {
        try { localStorage.setItem('profile', JSON.stringify(profile)); } catch { /* ignore */ }
        setRegStep(1);
      }
      // Don't keep the password in memory, and next time show "Sign in", not "Sign up".
      setAuthPassword(''); setAuthMessage(''); setAuthMode('login');
      setToken(res.data.token);
      setCurrentUser(res.data.name);
    } catch (err) {
      const data = err.response?.data;
      const msg = typeof data === 'string' ? data : (data?.message || data?.error || 'Something went wrong');
      setAuthMessage('❌ ' + msg);
    }
  };

  const handleForgotPassword = async () => {
    try {
      await axios.post(`${API}/auth/forgot-password`, { email: authEmail });
      setResetMessage('✅ If that email has an account, a 6-digit code is on its way.');
      setResetStep(2);
    } catch { setResetMessage('❌ Something went wrong. Try again.'); }
  };

  const handleResetPassword = async () => {
    if (!resetToken || !newPassword) {
      setResetMessage('❌ Please enter the 6-digit code and a new password.');
      return;
    }
    try {
      const res = await axios.post(`${API}/auth/reset-password`, {
        email: authEmail, token: resetToken, newPassword: newPassword
      });
      setResetMessage('✅ ' + res.data + ' You can now sign in!');
      setTimeout(() => {
        setAuthMode('login'); setResetStep(1);
        setResetToken(''); setNewPassword(''); setResetMessage('');
      }, 2000);
    } catch (err) {
      const data = err.response?.data;
      setResetMessage('❌ ' + (typeof data === 'string' && data ? data : 'Invalid or expired code.'));
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('userName');
    localStorage.removeItem('profile');   // personal data shouldn't stay on a shared computer
    setAuthMode('login'); setAuthPassword(''); setActiveTab('dashboard');
    setWater(0); setWaterLogs([]); setDailyHistory([]); setBodyFatLogs([]);
    setSleepLogs([]); setMoodLogs([]); setSupplementLogs([]); setCustomFoods([]);
    setToken(null); setCurrentUser(null);
    setIsAdmin(false); setAdminStats(null); setAdminError('');
    setFoodLogs([]); setStreak(0); setWeightLogs([]);
    setExerciseLogs([]); setTotalBurned(0);
    setChatHistory([]);
  };

  // Profile is saved to the account so it survives cleared browsers and other devices.
  // The server decides who is an admin (ADMIN_EMAILS on the backend). Anyone else
  // gets 404, so for normal users this quietly does nothing and no Admin tab appears.
  const fetchAdminStats = async (showErrors = false) => {
    setAdminLoading(true); setAdminError('');
    try {
      const res = await axios.get(`${API}/admin/stats`, { headers: { Authorization: `Bearer ${token}` } });
      setAdminStats(res.data); setIsAdmin(true);
    } catch (err) {
      const status = err.response?.status;
      if (status === 404) { setIsAdmin(false); setAdminStats(null); }
      else if (showErrors) setAdminError(status === 429 ? 'Too many refreshes. Wait a minute.' : 'Could not load admin stats.');
    }
    setAdminLoading(false);
  };

  const applyProfile = (p) => {
    if (p && p.age && p.weightLbs && p.heightFeet && p.sex && p.goal && p.activity) {
      const next = { age: p.age, weightLbs: p.weightLbs, heightFeet: p.heightFeet, heightInches: p.heightInches,
        sex: p.sex, activity: p.activity, goal: p.goal, units: p.units === 'metric' ? 'metric' : 'imperial' };
      setProfile(next);
      try { localStorage.setItem('profile', JSON.stringify(next)); } catch { /* ignore */ }
    }
  };

  const fetchProfile = async () => {
    try {
      const res = await axios.get(`${API}/profile`, { headers: { Authorization: `Bearer ${token}` } });
      applyProfile(res.data);
    } catch { /* offline: keep the cached profile */ }
  };

  const [profileError, setProfileError] = useState('');
  const [notifPermission, setNotifPermission] = useState(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported');
  const enableReminders = async () => {
    if (!('Notification' in window)) return;
    const result = await Notification.requestPermission();
    setNotifPermission(result);
  };
  // Switching units only changes how numbers are shown, so save it straight away.
  const changeUnits = async (units) => {
    setProfile(p => ({ ...p, units }));
    try {
      const saved = JSON.parse(localStorage.getItem('profile') || 'null');
      if (saved) localStorage.setItem('profile', JSON.stringify({ ...saved, units }));
    } catch { /* ignore */ }
    if (!token) return;
    try {
      const res = await axios.get(`${API}/profile`, { headers: { Authorization: `Bearer ${token}` } });
      await axios.put(`${API}/profile`, { ...res.data, units }, { headers: { Authorization: `Bearer ${token}` } });
    } catch { /* the next Save Profile will store it */ }
  };

  const saveProfile = async () => {
    setProfileError('');
    try {
      await axios.put(`${API}/profile`, profile, { headers: { Authorization: `Bearer ${token}` } });
      try { localStorage.setItem('profile', JSON.stringify(profile)); } catch { /* ignore */ }
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 2000);
    } catch (err) {
      setProfileError(err.response?.data?.error || 'Could not save your profile. Check your connection and try again.');
    }
  };

  // Food search goes through our server: it keeps the USDA key secret, reads the right
  // (kcal) energy value and returns real portions. Values come back per 100 g.
  // Accepts a query from the header search box; called from the Nutrition tab
  // (click / Enter) it uses what's typed there.
  const searchFood = async (queryOverride) => {
    const q = (typeof queryOverride === 'string' ? queryOverride : searchQuery).trim();
    if (!q || searching) return;
    setSearching(true); setSearchResults([]); setPicked(null); setMessage('');
    setLastQuery(q); setWorldState('idle');
    const headers = { Authorization: `Bearer ${token}` };
    // A barcode (8-14 digits) goes straight to the barcode lookup.
    if (/^\d{8,14}$/.test(q)) {
      try {
        const res = await axios.get(`${API}/foods/barcode/${q}`, { headers });
        setSearchResults([res.data]); setWorldState('done');
      } catch (err) {
        setMessage(err.response?.data?.error || '❌ Barcode lookup is unavailable right now.');
      }
      setSearching(false);
      return;
    }
    try {
      const res = await axios.get(`${API}/foods/search`, { params: { q }, headers });
      setSearchResults(res.data);
      if (res.data.length === 0) {
        setSearching(false);
        await searchWorld(q, []);   // nothing in USDA: look worldwide right away
        return;
      }
    } catch (err) {
      const status = err.response?.status;
      setMessage(status === 429 ? '⏳ Too many searches. Wait a minute and try again.'
        : '❌ Food search is unavailable right now. You can still log a custom food below.');
    }
    setSearching(false);
  };

  // Packaged foods from around the world (Open Food Facts), added under the USDA results.
  const searchWorld = async (q = lastQuery, current = searchResults) => {
    if (!q || worldState === 'loading') return;
    setWorldState('loading'); setMessage('');
    try {
      const res = await axios.get(`${API}/foods/world`, { params: { q }, headers: { Authorization: `Bearer ${token}` } });
      const have = new Set(current.map(f => f.upc).filter(Boolean));
      const extra = (Array.isArray(res.data) ? res.data : []).filter(f => !f.upc || !have.has(f.upc));
      setSearchResults([...current, ...extra]);
      if (current.length === 0 && extra.length === 0) setMessage(`No foods found for "${q}" in the US or worldwide databases.`);
    } catch (err) {
      setMessage(err.response?.data?.error || '❌ Worldwide search is unavailable right now.');
    }
    setWorldState('done');
  };

  // "Can't find it?" -> open the custom food form with the name filled in.
  const addAsCustomFood = (name) => {
    setCustomFoodName(name.slice(0, 120));
    setShowCustomForm(true);
    setTimeout(() => document.getElementById('custom-foods')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  // Macros for `qty` x portion of a food whose values are per 100 g.
  const portionMacros = (food, portion, qty) => {
    const factor = (portion.grams * qty) / 100;
    const r1 = v => Math.round(v * factor * 10) / 10;
    return {
      calories: Math.round(food.per100g.calories * factor),
      protein: r1(food.per100g.protein), carbs: r1(food.per100g.carbs), fat: r1(food.per100g.fat),
      grams: Math.round(portion.grams * qty * 10) / 10,
    };
  };

  // Pull in AI food tips written after the save, without replacing the list (so a food
  // that is still saving never disappears).
  const refreshInsights = async (date) => {
    try {
      const res = await axios.get(`${API}/foodlogs?date=${date}`, { headers: { Authorization: `Bearer ${token}` } });
      const byId = new Map((res.data || []).map(f => [f.id, f.insight]));
      setFoodLogs(prev => prev.map(f => (byId.get(f.id) && byId.get(f.id) !== f.insight ? { ...f, insight: byId.get(f.id) } : f)));
    } catch { /* tips are optional */ }
  };

  const logFood = async (food) => {
    const body = {
      foodName: food.name, calories: food.calories,
      protein: food.protein, carbs: food.carbs, fat: food.fat,
      mealType: mealType, date: selectedDate,
      fdcId: food.fdcId, servingLabel: food.servingLabel, quantity: food.quantity, grams: food.grams,
    };
    // Show it in the log right away; the server copy replaces it when the save finishes.
    const tempId = `pending-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setFoodLogs(prev => [...prev, { ...body, id: tempId, pending: true }]);
    if (food.photo) {
      // Same photo in the log right away (logged foods are keyed by name).
      photoAsked.current.add(food.name);
      setFoodPhotos(prev => ({ ...prev, [food.name]: food.photo }));
    }
    setSearchQuery(''); setSearchResults([]); setPicked(null);
    setMessage('✅ ' + food.name.substring(0, 40) + ' logged!');
    setTimeout(() => setMessage(''), 3000);
    try {
      const res = await axios.post(`${API}/foodlogs`, body, { headers: { Authorization: `Bearer ${token}` } });
      setFoodLogs(prev => prev.map(f => (f.id === tempId ? res.data : f)));
      fetchStreak(); fetchDailyHistory();
      setTimeout(() => refreshInsights(body.date), 4000);   // the AI tip is written in the background

      // Check if this food log pushed us past 80%/100% of calorie goal
      const userId = getUserIdFromToken(token);
      if (userId) {
        const newTotal = totalCalories + food.calories;
        axios.post(`${API}/push/check-threshold`, {
          userId: userId,
          totalCalories: newTotal,
          calorieGoal: dailyGoal,
        }, { headers: { Authorization: `Bearer ${token}` } }).catch(err => {
          console.log('Threshold check failed:', err);
        });
      }
    } catch {
      setFoodLogs(prev => prev.filter(f => f.id !== tempId));   // undo the instant add
      setMessage('❌ Could not save that food. Check your connection and try again.');
    }
  };

  // Removes it from the screen at once; puts it back if the server says no.
  const deleteFood = async (id) => {
    if (String(id).startsWith('pending-')) return;   // still saving: nothing to delete yet
    const removed = foodLogs.find(f => f.id === id);
    setFoodLogs(prev => prev.filter(f => f.id !== id));
    try {
      await axios.delete(`${API}/foodlogs/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchStreak(); fetchDailyHistory();
    } catch {
      if (removed) setFoodLogs(prev => (prev.some(f => f.id === id) ? prev : [...prev, removed]));
      setMessage('❌ Could not delete that food. Please try again.');
    }
  };

  const totalCalories = Math.round(foodLogs.reduce((sum, f) => sum + f.calories, 0));
  const totalProtein = Math.round(foodLogs.reduce((sum, f) => sum + f.protein, 0) * 10) / 10;
  const totalCarbs = Math.round(foodLogs.reduce((sum, f) => sum + f.carbs, 0) * 10) / 10;
  const totalFat = Math.round(foodLogs.reduce((sum, f) => sum + f.fat, 0) * 10) / 10;
  const caloriePercent = Math.min((totalCalories / dailyGoal) * 100, 100);
  // Protein from body weight (about 0.7-0.8 g per lb), not a % of calories, which gave
  // unrealistic targets like 205 g. Fat about 28% of calories; carbs take the rest.
  const proteinPerLb = profile.goal === 'maintain' ? 0.7 : 0.8;
  const proteinGoal = Math.round(Math.min(Math.max(profile.weightLbs * proteinPerLb, 50), 220));
  const fatGoal = Math.round(dailyGoal * 0.28 / 9);
  const carbsGoal = Math.max(Math.round((dailyGoal - proteinGoal * 4 - fatGoal * 9) / 4), 50);

  // --- Smart Reminders ---
  const getSmartReminders = () => {
    const now = new Date();
    const hour = now.getHours();
    const reminders = [];

    const hasBreakfast = foodLogs.some(f => f.mealType === 'breakfast');
    const hasLunch = foodLogs.some(f => f.mealType === 'lunch');
    const hasDinner = foodLogs.some(f => f.mealType === 'dinner');
    const todayExercise = exerciseLogs.length > 0;
    const calorieRemaining = dailyGoal - totalCalories + totalBurned;
    const proteinRemaining = proteinGoal - totalProtein;

    // Breakfast reminder (6am–10am)
    if (hour >= 6 && hour < 10 && !hasBreakfast) {
      reminders.push({ icon: '🌅', title: 'Log Breakfast', desc: "Start the day right — you haven't logged breakfast yet.", color: '#5B4FD4' });
    }
    // Lunch reminder (11am–2pm)
    if (hour >= 11 && hour < 14 && !hasLunch) {
      reminders.push({ icon: '☀️', title: 'Log Lunch', desc: "It's lunchtime — don't forget to log your meal.", color: '#1D9E75' });
    }
    // Dinner reminder (5pm–9pm)
    if (hour >= 17 && hour < 21 && !hasDinner) {
      reminders.push({ icon: '🌙', title: 'Log Dinner', desc: "Evening coming up — log dinner to keep your streak.", color: '#D85A30' });
    }
    // Water reminder
    if (water < 4 && hour >= 12) {
      reminders.push({ icon: '💧', title: 'Drink More Water', desc: `Only ${water}/8 glasses so far. Aim for at least 8 today.`, color: '#3B82F6' });
    } else if (water < 8 && hour >= 18) {
      reminders.push({ icon: '💧', title: 'Almost There — Water', desc: `${water}/8 glasses. ${8 - water} more to hit your goal.`, color: '#3B82F6' });
    }
    // Calorie warning — under 20% by 8pm
    if (hour >= 20 && calorieRemaining > dailyGoal * 0.2) {
      reminders.push({ icon: '🎯', title: 'Low Calorie Day', desc: `Only ${totalCalories} of ${dailyGoal} calories logged. Consider a snack.`, color: '#E8820C' });
    }
    // Over calorie goal
    if (totalCalories > dailyGoal * 1.1) {
      reminders.push({ icon: '⚠️', title: 'Over Calorie Goal', desc: `You're ${totalCalories - dailyGoal} cal over today's goal. Stay mindful.`, color: '#D85A30' });
    }
    // Protein reminder
    if (proteinRemaining > 20 && hour >= 15) {
      reminders.push({ icon: '💪', title: 'Protein Goal', desc: `${Math.round(proteinRemaining)}g of protein left to hit your goal. Add a high-protein snack.`, color: '#1D9E75' });
    }
    // Exercise reminder (afternoon with no exercise)
    if (!todayExercise && hour >= 14 && hour < 20) {
      reminders.push({ icon: '🏃', title: 'No Exercise Logged', desc: "You haven't logged any activity today. Even a walk counts!", color: '#7C5CFC' });
    }
    // Streak at risk (end of day, nothing logged)
    if (streak > 0 && foodLogs.length === 0 && hour >= 20) {
      reminders.push({ icon: '🔥', title: 'Streak at Risk!', desc: `Your ${streak}-day streak will reset if you don't log anything today.`, color: '#D85A30' });
    }
    // All good message when nothing to remind
    if (reminders.length === 0) {
      reminders.push({ icon: '✅', title: "You're on track!", desc: 'All goals looking good today. Keep it up!', color: '#1D9E75' });
    }
    return reminders;
  };
  const smartReminders = getSmartReminders();
  const unreadCount = smartReminders.filter(r => r.icon !== '✅').length;

  const mealCategories = [
    { key: 'breakfast', label: '🌅 Breakfast', color: '#5B4FD4' },
    { key: 'lunch', label: '☀️ Lunch', color: '#1D9E75' },
    { key: 'dinner', label: '🌙 Dinner', color: '#D85A30' },
    { key: 'snack', label: '🍎 Snack', color: '#E8820C' },
  ];

  const exerciseCategories = [
    { key: 'cardio', label: '🏃 Cardio' },
    { key: 'strength', label: '🏋️ Strength' },
    { key: 'hiit', label: '⚡ HIIT' },
    { key: 'yoga', label: '🧘 Yoga' },
    { key: 'cycling', label: '🚴 Cycling' },
    { key: 'swimming', label: '🏊 Swimming' },
    { key: 'walking', label: '🚶 Walking' },
    { key: 'sports', label: '⚽ Sports' },
  ];

  const MET_VALUES = { cardio:8, strength:5, hiit:10, yoga:3, cycling:7, swimming:8, running:9, walking:4, sports:7 };
  const isToday = selectedDate === toLocalISO();
  const getHour = () => new Date().getHours();
  const greeting = getHour() < 12 ? 'Good morning' : getHour() < 17 ? 'Good afternoon' : 'Good evening';
  const greetingEmoji = getHour() < 12 ? '☀️' : getHour() < 17 ? '🌤️' : '🌙';

  const bmi = profile.weightLbs && profile.heightFeet ?
    ((profile.weightLbs / ((profile.heightFeet * 12 + profile.heightInches) ** 2)) * 703).toFixed(1) : null;
  // Color the BMI by category (it used to be green even for "Obese").
  const bmiTone = !bmi ? { color: 'var(--color-ink-secondary)', bg: 'transparent' }
    : bmi < 18.5 ? { color: '#9A5300', bg: '#FEF4E8' }
    : bmi < 25 ? { color: '#137A59', bg: '#EDFAF5' }
    : bmi < 30 ? { color: '#9A5300', bg: '#FEF4E8' }
    : { color: '#B23E14', bg: '#FEF4EE' };
  const bmiLabel = bmi ? (bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal' : bmi < 30 ? 'Overweight' : 'Obese') : null;

  const estimatedBurn = exerciseDuration
    ? Math.round((MET_VALUES[exerciseCategory] || 6) * (profile.weightLbs * 0.453592) * parseInt(exerciseDuration || 0) / 60)
    : 0;

  // Health score (0-100) from the selected day's real habits. An empty day scores near 0.
  //   Nutrition 40 (calories vs goal 25, protein vs goal 15) - only if food is logged
  //   Activity 20 · Hydration 15 · Sleep 15 (7-9 h best) · Consistency 10 (streak)
  const scoreSleep = sleepLogs.find(sl => String(sl.date).slice(0, 10) === selectedDate);
  const scoreParts = (() => {
    let nutrition = 0;
    if (totalCalories > 0) {
      const ratio = totalCalories / dailyGoal;
      nutrition += ratio >= 0.85 && ratio <= 1.1 ? 25 : ratio >= 0.7 && ratio <= 1.2 ? 15 : 5;
      const pr = totalProtein / proteinGoal;
      nutrition += pr >= 0.9 ? 15 : pr >= 0.6 ? 8 : pr > 0 ? 3 : 0;
    }
    const minutes = exerciseLogs.reduce((m, e) => m + (e.durationMinutes || 0), 0);
    const activity = totalBurned >= 300 || minutes >= 30 ? 20 : exerciseLogs.length > 0 ? 10 : 0;
    const hydration = Math.round(Math.min(water, 8) / 8 * 15);
    const hrs = scoreSleep?.hoursSlept;
    const sleep = hrs == null ? 0 : hrs >= 7 && hrs <= 9 ? 15 : (hrs >= 6 && hrs < 7) || (hrs > 9 && hrs <= 10) ? 8 : 3;
    const consistency = streak >= 7 ? 10 : streak >= 3 ? 6 : streak >= 1 ? 3 : 0;
    return { nutrition, activity, hydration, sleep, consistency };
  })();
  const healthScore = Math.min(100,
    scoreParts.nutrition + scoreParts.activity + scoreParts.hydration + scoreParts.sleep + scoreParts.consistency);
  const healthScoreTitle = `Health Score ${healthScore}/100. Nutrition ${scoreParts.nutrition}/40, activity ${scoreParts.activity}/20, hydration ${scoreParts.hydration}/15, sleep ${scoreParts.sleep}/15, consistency ${scoreParts.consistency}/10`;
  const healthLabel = healthScore >= 80 ? 'Excellent' : healthScore >= 60 ? 'Good' : healthScore >= 40 ? 'Fair' : 'Needs Work';

  // Achievements that history can prove stay unlocked (based on the last 90 days), instead of
  // re-locking whenever you look at a day where you didn't do it.
  const loggedHistory = dailyHistory.filter(d => d.calories != null);
  const everCalorieGoal = loggedHistory.some(d => d.calories >= dailyGoal * 0.9 && d.calories <= dailyGoal * 1.05);
  const everProteinGoal = loggedHistory.some(d => d.protein >= proteinGoal);
  const everFiveFoods = loggedHistory.some(d => d.items >= 5);
  const everAllMeals = loggedHistory.some(d => d.meals >= 4);
  const achievements = [
    { id: 'first_food', icon: '🌱', title: 'First Step', desc: 'Logged your first food', unlocked: loggedHistory.length > 0 || foodLogs.length > 0 || weightLogs.length > 0 || exerciseLogs.length > 0, color: '#1D9E75', bg: '#EDFAF5', border: '#BAF0D8' },
    { id: 'streak_3', icon: '🔥', title: 'On Fire', desc: '3 day logging streak', unlocked: streak >= 3, color: '#E8820C', bg: '#FEF4E8', border: '#F5D4A8' },
    { id: 'streak_7', icon: '⭐', title: 'Week Warrior', desc: '7 day logging streak', unlocked: streak >= 7, color: '#5B4FD4', bg: '#F0EFFD', border: '#DDD8FF' },
    { id: 'streak_30', icon: '💎', title: 'Monthly Master', desc: '30 day logging streak', unlocked: streak >= 30, color: '#5B4FD4', bg: '#F0EFFD', border: '#DDD8FF' },
    { id: 'calorie_goal', icon: '🎯', title: 'On Target', desc: 'Finished a day within 90-105% of your calorie goal', unlocked: everCalorieGoal || (totalCalories > 0 && totalCalories <= dailyGoal * 1.05 && totalCalories >= dailyGoal * 0.9), color: '#1D9E75', bg: '#EDFAF5', border: '#BAF0D8' },
    { id: 'protein_goal', icon: '💪', title: 'Protein King', desc: 'Hit your protein goal in a day', unlocked: everProteinGoal || totalProtein >= proteinGoal, color: '#5B4FD4', bg: '#F0EFFD', border: '#DDD8FF' },
    { id: 'hydration', icon: '💧', title: 'Hydration Hero', desc: 'Drank all 8 glasses of water', unlocked: water >= 8, color: '#3B82F6', bg: '#EFF6FF', border: '#BFDBFE' },
    { id: 'first_exercise', icon: '🏃', title: 'Fitness Starter', desc: 'Logged your first workout', unlocked: exerciseLogs.length > 0, color: '#E8820C', bg: '#FEF4E8', border: '#F5D4A8' },
    { id: 'burned_500', icon: '🔥', title: 'Calorie Crusher', desc: 'Burned 500+ calories in a day', unlocked: totalBurned >= 500, color: '#D85A30', bg: '#FEF0EC', border: '#F5C4A8' },
    { id: 'weight_logged', icon: '⚖️', title: 'Scale Master', desc: 'Logged your weight', unlocked: weightLogs.length > 0, color: '#1D9E75', bg: '#EDFAF5', border: '#BAF0D8' },
    { id: 'weight_loss', icon: '📉', title: 'Losing It', desc: 'Lost weight since you started', unlocked: weightLogs.length >= 2 && weightLogs[0].weightLbs < weightLogs[weightLogs.length - 1].weightLbs, color: '#1D9E75', bg: '#EDFAF5', border: '#BAF0D8' },
    { id: 'five_foods', icon: '🍽️', title: 'Food Tracker', desc: 'Logged 5+ foods in a day', unlocked: everFiveFoods || foodLogs.length >= 5, color: '#5B4FD4', bg: '#F0EFFD', border: '#DDD8FF' },
    { id: 'all_meals', icon: '🌟', title: 'Full Day', desc: 'Logged all 4 meal types in a day', unlocked: everAllMeals || mealCategories.every(cat => foodLogs.some(f => f.mealType === cat.key)), color: '#E8820C', bg: '#FEF4E8', border: '#F5D4A8' },
    { id: 'bmi_normal', icon: '❤️', title: 'Healthy Range', desc: 'BMI in the normal range', unlocked: bmi && parseFloat(bmi) >= 18.5 && parseFloat(bmi) < 25, color: '#D85A30', bg: '#FEF0EC', border: '#F5C4A8' },
  ];
  const unlockedCount = achievements.filter(a => a.unlocked).length;

  // Progress charts: the server returns every day in range (null on days with nothing logged),
  // so gaps show as gaps instead of fake zero-calorie days.
  const rangeDays = chartRange === '7D' ? 7 : chartRange === '30D' ? 30 : 90;
  const historyInRange = dailyHistory.slice(-rangeDays);
  const loggedDays = historyInRange.filter(d => d.calories != null).length;
  const tooltipStyle = {
    contentStyle: { background: darkMode ? '#1a1a2e' : '#fff', border: darkMode ? '1px solid rgba(255,255,255,.1)' : '.5px solid #EBEBF0', borderRadius: '12px', fontSize: '12px' },
    labelStyle: { color: darkMode ? '#F0F0FF' : '#0A0A14', fontWeight: '600' },
  };

  const pieData = [
    { name: 'Protein', value: Math.round(totalProtein * 4), grams: totalProtein, pct: totalCalories > 0 ? Math.round((totalProtein * 4 / totalCalories) * 100) : 0 },
    { name: 'Carbs', value: Math.round(totalCarbs * 4), grams: totalCarbs, pct: totalCalories > 0 ? Math.round((totalCarbs * 4 / totalCalories) * 100) : 0 },
    { name: 'Fat', value: Math.round(totalFat * 9), grams: totalFat, pct: totalCalories > 0 ? Math.round((totalFat * 9 / totalCalories) * 100) : 0 },
  ];
  const pieColors = ['#5B4FD4', '#1D9E75', '#E8820C'];




  // --- Supplement functions ---
  const fetchSupplements = async () => {
    if (!token) return;
    try {
      const res = await axios.get(`${API}/supplements`, { headers: { Authorization: `Bearer ${token}` } });
      setSupplementLogs(res.data);
    } catch { /* list stays as it was; the next load retries */ }
  };
  const logSupplement = async () => {
    if (!suppName.trim()) return setSuppMsg('Enter supplement name');
    try {
      await axios.post(`${API}/supplements`, {
        supplementName: suppName, dosage: suppDosage, unit: suppUnit, timeOfDay: suppTime, date: toLocalISO()
      }, { headers: { Authorization: `Bearer ${token}` } });
      setSuppName(''); setSuppDosage(''); setSuppMsg('✅ Logged!');
      fetchSupplements();
      setTimeout(() => setSuppMsg(''), 2000);
    } catch { setSuppMsg('Error logging supplement'); }
  };
  const deleteSupplement = async (id) => {
    await axios.delete(`${API}/supplements/${id}`, { headers: { Authorization: `Bearer ${token}` } });
    fetchSupplements();
  };

  // --- Sleep functions ---
  const fetchSleep = async (date) => {
    if (!token) return;
    try {
      const url = date ? `${API}/sleep?date=${encodeURIComponent(date)}` : `${API}/sleep`;
      const res = await axios.get(url, { headers: { Authorization: `Bearer ${token}` } });
      setSleepLogs(res.data);
    } catch { /* list stays as it was; the next load retries */ }
  };
  const logSleep = async () => {
    if (!sleepHours) return setSleepMsg('Enter hours slept');
    try {
      await axios.post(`${API}/sleep`, {
        hoursSlept: parseFloat(sleepHours), quality: sleepQuality,
        bedtime: sleepBedtime, wakeTime: sleepWakeTime, notes: sleepNotes, date: toLocalISO()
      }, { headers: { Authorization: `Bearer ${token}` } });
      setSleepHours(''); setSleepBedtime(''); setSleepWakeTime(''); setSleepNotes('');
      setSleepMsg('✅ Sleep logged!');
      fetchSleep();
      setTimeout(() => setSleepMsg(''), 2000);
    } catch { setSleepMsg('Error logging sleep'); }
  };
  const deleteSleep = async (id) => {
    await axios.delete(`${API}/sleep/${id}`, { headers: { Authorization: `Bearer ${token}` } });
    fetchSleep();
  };

  // --- Mood functions ---
  const fetchMood = async () => {
    if (!token) return;
    try {
      const res = await axios.get(`${API}/mood`, { headers: { Authorization: `Bearer ${token}` } });
      setMoodLogs(res.data);
    } catch { /* list stays as it was; the next load retries */ }
  };
  const logMood = async () => {
    const labels = ['', 'Awful', 'Bad', 'Meh', 'Okay', 'Fine', 'Good', 'Great', 'Amazing', 'Fantastic', 'Perfect'];
    try {
      await axios.post(`${API}/mood`, {
        moodScore, moodLabel: labels[moodScore] || 'Good',
        energyLevel: moodEnergy, stressLevel: moodStress, notes: moodNotes, date: toLocalISO()
      }, { headers: { Authorization: `Bearer ${token}` } });
      setMoodNotes(''); setMoodMsg('✅ Mood logged!');
      fetchMood();
      setTimeout(() => setMoodMsg(''), 2000);
    } catch { setMoodMsg('Error logging mood'); }
  };
  const deleteMood = async (id) => {
    await axios.delete(`${API}/mood/${id}`, { headers: { Authorization: `Bearer ${token}` } });
    fetchMood();
  };

  // --- Custom Food functions ---
  const fetchCustomFoods = async () => {
    if (!token) return;
    try {
      const res = await axios.get(`${API}/custom-foods`, { headers: { Authorization: `Bearer ${token}` } });
      setCustomFoods(res.data);
    } catch { /* list stays as it was; the next load retries */ }
  };
  const saveCustomFood = async () => {
    if (!customFoodName.trim() || !customFoodCal) return setCustomFoodMsg('Enter name and calories');
    try {
      await axios.post(`${API}/custom-foods`, {
        foodName: customFoodName, calories: parseFloat(customFoodCal),
        protein: parseFloat(customFoodProtein) || 0,
        carbs: parseFloat(customFoodCarbs) || 0,
        fat: parseFloat(customFoodFat) || 0,
        servingSize: parseFloat(customFoodServing) || 100,
        servingUnit: customFoodUnit
      }, { headers: { Authorization: `Bearer ${token}` } });
      setCustomFoodName(''); setCustomFoodCal(''); setCustomFoodProtein('');
      setCustomFoodCarbs(''); setCustomFoodFat('');
      setCustomFoodMsg('✅ Saved!'); setShowCustomForm(false);
      fetchCustomFoods();
      setTimeout(() => setCustomFoodMsg(''), 2000);
    } catch { setCustomFoodMsg('Error saving food'); }
  };
  const logCustomFood = async (cf) => {
    try {
      const res = await axios.post(`${API}/custom-foods/${cf.id}/log`, { mealType, date: selectedDate },
        { headers: { Authorization: `Bearer ${token}` } });
      setMessage(`✅ ${cf.foodName} logged!`);
      if (res.data && res.data.id != null) setFoodLogs(prev => [...prev, res.data]);
      else fetchFoodLogs(selectedDate);
      fetchStreak(); fetchDailyHistory();
      setTimeout(() => setMessage(''), 2000);
    } catch { setMessage('❌ Could not log that food. Please try again.'); }
  };
  const deleteCustomFood = async (id) => {
    await axios.delete(`${API}/custom-foods/${id}`, { headers: { Authorization: `Bearer ${token}` } });
    fetchCustomFoods();
  };



  // Food photos: ask our server once per food per session. The server looks up a few
  // new foods per call, so anything still missing is asked for once more shortly after.
  const loadFoodPhotos = useCallback(async (items, retry = true) => {
    if (!token) return;
    const seen = new Set();
    const todo = items.filter(i => i.id && i.name && !photoAsked.current.has(i.id) && !seen.has(i.id) && seen.add(i.id)).slice(0, 30);
    if (todo.length === 0) return;
    todo.forEach(i => photoAsked.current.add(i.id));
    let found = {};
    try {
      const res = await axios.post(`${API}/foods/images`, { items: todo }, { headers: { Authorization: `Bearer ${token}` } });
      if (res.data && typeof res.data === 'object' && !Array.isArray(res.data)) found = res.data;
      setFoodPhotos(prev => ({ ...prev, ...found }));
    } catch {
      // Photos are decoration: on any error the plate icon stays.
    }
    const missing = todo.filter(i => !found[i.id]);
    if (retry && missing.length > 0) {
      setTimeout(() => {
        missing.forEach(i => photoAsked.current.delete(i.id));
        loadFoodPhotos(missing, false);
      }, 2500);
    }
  }, [token]);

  useEffect(() => {
    if (searchResults.length) loadFoodPhotos(searchResults.map(f => ({ id: photoKey(f), name: f.name, upc: f.upc || null })));
  }, [searchResults, loadFoodPhotos]);

  useEffect(() => {
    if (foodLogs.length) loadFoodPhotos(foodLogs.map(f => ({ id: f.foodName, name: f.foodName })));
  }, [foodLogs, loadFoodPhotos]);

  // --- Dashboard derived values ---
  const sameDay = (d) => d != null && String(d).slice(0, 10) === selectedDate;
  const daySleep = sleepLogs.find(s => sameDay(s.date)) || null;
  const latestWeight = weightLogs.length > 0 ? weightLogs[0].weightLbs : null;
  const latestBodyFat = bodyFatLogs.length > 0 ? bodyFatLogs[0].bodyFatPercent : null;
  const mealsLogged = new Set(foodLogs.map(f => f.mealType)).size;
  const dailyFocus = [
    { key: 'meals', label: 'Log 3 meals', done: mealsLogged >= 3, tab: 'log' },
    { key: 'water', label: 'Drink 8 glasses', done: water >= 8, tab: null },
    { key: 'protein', label: `Hit ${proteinGoal}g protein`, done: totalProtein >= proteinGoal, tab: 'log' },
    { key: 'move', label: 'Move your body', done: exerciseLogs.length > 0, tab: 'exercise' },
  ];
  const achievementProgress = {
    streak_3: streak / 3, streak_7: streak / 7, streak_30: streak / 30,
    calorie_goal: dailyGoal > 0 ? totalCalories / dailyGoal : 0,
    protein_goal: proteinGoal > 0 ? totalProtein / proteinGoal : 0,
  };
  const dashBadges = achievements
    .map(a => ({ ...a, progress: a.unlocked ? 1 : (achievementProgress[a.id] || 0) }))
    .sort((a, b) => b.progress - a.progress)
    .slice(0, 6);
  const coachPrompts = ['What should I eat next?', 'How is my protein today?', 'Plan a quick workout'];
  const openCoachWith = (prompt) => { setActiveTab('coach'); askAiCoach(prompt); };
  // One plain-language summary for the dashboard's AI Coach card, built from today's numbers.
  const dashCoachText = (() => {
    if (totalCalories === 0) return 'Nothing logged yet today. Start with breakfast and I will track your calories and macros as you go.';
    const calPct = Math.round((totalCalories / dailyGoal) * 100);
    const gaps = [
      { name: 'protein', p: proteinGoal ? totalProtein / proteinGoal : 1 },
      { name: 'carbs', p: carbsGoal ? totalCarbs / carbsGoal : 1 },
      { name: 'fat', p: fatGoal ? totalFat / fatGoal : 1 },
    ].sort((a, b) => a.p - b.p);
    const best = gaps[gaps.length - 1].name;
    const low = gaps[0];
    const lowTip = low.name === 'protein' ? 'Consider adding more protein to support your fitness goals.'
      : low.name === 'carbs' ? 'A serving of whole grains or fruit would round out your carbs.'
      : 'A little healthy fat, like nuts or avocado, would balance the day.';
    return `You're ${calPct}% into your calorie goal and furthest along on ${best}. ${low.p < 0.8 ? lowTip : 'Your macros are well balanced today.'}`;
  })();

  // Header search: questions go to the AI coach, anything else searches foods.
  const handleGlobalSearch = (e) => {
    e.preventDefault();
    const q = globalQuery.trim();
    if (!q) return;
    const isQuestion = /\?$/.test(q) || /^(what|how|why|should|can|could|is|are|do|does|help|plan|give|suggest|tell)\b/i.test(q);
    if (isQuestion) {
      openCoachWith(q);
    } else {
      setSearchQuery(q);
      setActiveTab('log');
      searchFood(q);
    }
    setGlobalQuery('');
  };

  const DAILY_QUOTES = [
    'Consistency today builds the healthier tomorrow you want.',
    'Small steps every day add up to big results.',
    'Fuel your body like it matters, because it does.',
    'Progress, not perfection.',
    'Every healthy choice compounds.',
    'Move a little, eat well, rest deeply.',
    'You don\u2019t have to be extreme, just consistent.',
  ];
  const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 86400000);
  const dailyQuote = DAILY_QUOTES[dayOfYear % DAILY_QUOTES.length];
  const weekBars = dailyHistory.slice(-7).map(r => ({
    day: r.day,
    h: r.calories == null ? 6 : Math.max(10, Math.min(100, Math.round((r.calories / dailyGoal) * 100))),
    logged: r.calories != null,
  }));

  if (!token) {
    return (
      <div className="auth-page">
        <div className="auth-container">
          <div className="auth-logo">
            <span className="auth-logo-icon">💪</span>
            <h1 className="auth-logo-text">LifeOS</h1>
            <p className="auth-logo-sub">Your personal health intelligence</p>
          </div>
          <div className="auth-card">
            {authMode === 'forgot' ? (
              <>
                <h2 className="auth-title">Reset Password</h2>
                <p className="auth-subtitle">{resetStep === 1 ? 'Enter your email to receive a 6-digit reset code' : 'Enter the 6-digit code from your email'}</p>
                {resetStep === 1 && (<>
                  <div className="input-group"><label>Email</label>
                    <input className="auth-input" placeholder="you@example.com" value={authEmail} onChange={e => setAuthEmail(e.target.value)}/></div>
                  {resetMessage && <p className={resetMessage.startsWith('✅') ? 'auth-success' : 'auth-error'}>{resetMessage}</p>}
                  <button className="auth-btn" onClick={handleForgotPassword}>Send Reset Code</button>
                </>)}
                {resetStep === 2 && (<>
                  <div className="input-group"><label>6-digit code</label>
                    <input className="auth-input" placeholder="123456" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={resetToken} onChange={e => setResetToken(e.target.value.replace(/\D/g, '').slice(0, 6))}/></div>
                  <div className="input-group"><label>New Password</label>
                    <input className="auth-input" type="password" placeholder="••••••••" value={newPassword} onChange={e => setNewPassword(e.target.value)}/></div>
                  {resetMessage && <p className={resetMessage.startsWith('✅') ? 'auth-success' : 'auth-error'}>{resetMessage}</p>}
                  <button className="auth-btn" onClick={handleResetPassword}>Reset Password</button>
                </>)}
                <p className="auth-switch">Remember it? <span onClick={() => { setAuthMode('login'); setResetStep(1); setResetMessage(''); }}>Sign In</span></p>
              </>
            ) : (
              <>
                {authMode === 'register' && regStep === 2 ? (<>
                  <h2 className="auth-title">About you</h2>
                  <p className="auth-subtitle">Step 2 of 2 · Used only to calculate your calorie and protein goals</p>
                  <div className="input-group"><label id="reg-units">Units</label>
                    <UnitsToggle id="reg-units" units={profile.units} onChange={u => setProfile(p => ({ ...p, units: u }))} /></div>
                  <div className="input-group"><label>Sex (for metabolic rate)</label>
                    <div className="profile-options">
                      {['male', 'female'].map(sx => (
                        <button key={sx} type="button" className={`profile-option ${profile.sex === sx ? 'profile-option-active' : ''}`}
                          onClick={() => setProfile({ ...profile, sex: sx })}>{sx === 'male' ? 'Male' : 'Female'}</button>
                      ))}
                    </div></div>
                  <div className="auth-row">
                    <div className="input-group"><label htmlFor="reg-age">Age</label>
                      <input id="reg-age" className="auth-input" type="number" min="13" max="100" value={profile.age}
                        onChange={e => setProfile({ ...profile, age: parseInt(e.target.value, 10) || 0 })}/></div>
                    <div className="input-group"><label htmlFor="reg-weight">Weight ({weightUnit(profile.units)})</label>
                      <ConvertedNumberInput id="reg-weight" className="auth-input" step="0.1" value={profile.weightLbs}
                        toDisplay={v => isMetric(profile.units) ? lbToKg(v) : v} fromDisplay={n => isMetric(profile.units) ? kgToLb(n) : n}
                        onValue={v => setProfile(p => ({ ...p, weightLbs: Math.round(v * 10) / 10 }))} /></div>
                  </div>
                  {isMetric(profile.units) ? (
                    <div className="input-group"><label htmlFor="reg-cm">Height (cm)</label>
                      <ConvertedNumberInput id="reg-cm" className="auth-input" decimals={0} value={profile.heightFeet * 12 + profile.heightInches}
                        toDisplay={inToCm} fromDisplay={cmToIn} onValue={v => setProfile(p => ({ ...p, ...ftInFromInches(v) }))} /></div>
                  ) : (
                  <div className="auth-row">
                    <div className="input-group"><label htmlFor="reg-ft">Height (ft)</label>
                      <input id="reg-ft" className="auth-input" type="number" min="3" max="8" value={profile.heightFeet}
                        onChange={e => setProfile({ ...profile, heightFeet: parseInt(e.target.value, 10) || 0 })}/></div>
                    <div className="input-group"><label htmlFor="reg-in">Height (in)</label>
                      <input id="reg-in" className="auth-input" type="number" min="0" max="11" value={profile.heightInches}
                        onChange={e => setProfile({ ...profile, heightInches: parseInt(e.target.value, 10) || 0 })}/></div>
                  </div>
                  )}
                  <div className="input-group"><label>Goal</label>
                    <div className="profile-options">
                      {[{ v: 'lose', l: 'Lose weight' }, { v: 'maintain', l: 'Maintain' }, { v: 'gain', l: 'Build muscle' }].map(g => (
                        <button key={g.v} type="button" className={`profile-option ${profile.goal === g.v ? 'profile-option-active' : ''}`}
                          onClick={() => setProfile({ ...profile, goal: g.v })}>{g.l}</button>
                      ))}
                    </div></div>
                  <div className="input-group"><label htmlFor="reg-activity">Activity level</label>
                    <select id="reg-activity" className="auth-input" value={profile.activity}
                      onChange={e => setProfile({ ...profile, activity: e.target.value })}>
                      <option value="sedentary">Sedentary (desk job, little exercise)</option>
                      <option value="light">Light (exercise 1-3 days/week)</option>
                      <option value="moderate">Moderate (exercise 3-5 days/week)</option>
                      <option value="active">Active (exercise 6-7 days/week)</option>
                      <option value="veryactive">Very active (hard training or physical job)</option>
                    </select></div>
                  <div className="auth-goal-preview">Your starting goal: <strong>{dailyGoal} kcal</strong> · {proteinGoal} g protein per day</div>
                  <label className="auth-consent">
                    <input type="checkbox" checked={agreedPrivacy} onChange={e => setAgreedPrivacy(e.target.checked)} />
                    <span>I agree to the <a href="/privacy.html" target="_blank" rel="noopener">Privacy Policy</a> and to LifeOS storing the health data I log (weight, food, sleep and similar) to run the app.</span>
                  </label>
                  {authMessage && <p className="auth-error">{authMessage}</p>}
                  <button className="auth-btn" onClick={handleAuth}>Create Account</button>
                  <p className="auth-switch"><span onClick={() => { setRegStep(1); setAuthMessage(''); }}>← Back</span></p>
                </>) : (<>
                <h2 className="auth-title">{authMode === 'login' ? 'Welcome back' : 'Create account'}</h2>
                <p className="auth-subtitle">{authMode === 'login' ? 'Sign in to continue your journey' : 'Step 1 of 2 · Start tracking your health today'}</p>
                {authMode === 'register' && (
                  <div className="input-group"><label>Full Name</label>
                    <input className="auth-input" placeholder="AJ Rayamajhi" value={authName} onChange={e => setAuthName(e.target.value)}/></div>
                )}
                <div className="input-group"><label>Email</label>
                  <input className="auth-input" placeholder="you@example.com" value={authEmail} onChange={e => setAuthEmail(e.target.value)}/></div>
                <div className="input-group"><label>Password</label>
                  <input className="auth-input" type="password" placeholder="••••••••" value={authPassword}
                    onChange={e => setAuthPassword(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleAuth()}/></div>
                {authMode === 'register' && <p className="auth-hint">At least 8 characters.</p>}
                {authMessage && <p className="auth-error">{authMessage}</p>}
                <button className="auth-btn" onClick={handleAuth}>{authMode === 'login' ? 'Sign In' : 'Continue'}</button>
                {authMode === 'login' && <p className="forgot-link" onClick={() => { setAuthMode('forgot'); setResetStep(1); }}>Forgot Password?</p>}
                <p className="auth-switch">
                  {authMode === 'login' ? "Don't have an account? " : 'Already have an account? '}
                  <span onClick={() => { setAuthMode(authMode === 'login' ? 'register' : 'login'); setAuthMessage(''); setRegStep(1); }}>
                    {authMode === 'login' ? 'Sign Up' : 'Sign In'}
                  </span>
                </p>
                <p className="auth-legal"><a href="/privacy.html" target="_blank" rel="noopener">Privacy Policy</a></p>
                </>)}
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <nav className="sidebar">
        <div className="sidebar-logo">
          <div className="sidebar-logo-mark">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M7 1.5L12.5 7L7 12.5L1.5 7L7 1.5Z" stroke="white" strokeWidth="1.5" strokeLinejoin="round"/>
            </svg>
          </div>
          <span className="sidebar-logo-text">LifeOS</span>
        </div>

        <div className="nav-section-label">Main</div>
        {[
          { id: 'dashboard', icon: 'home', label: 'Dashboard' },
          { id: 'log', icon: 'utensils', label: 'Nutrition', badge: foodLogs.length > 0 ? foodLogs.length : null },
          { id: 'exercise', icon: 'run', label: 'Activity', badge: exerciseLogs.length > 0 ? exerciseLogs.length : null },
          { id: 'progress', icon: 'chart', label: 'Progress' },
          { id: 'achievements', icon: 'star', label: 'Achievements', badge: unlockedCount > 0 ? `${unlockedCount}` : null },
          { id: 'bodyfat', icon: 'ruler', label: 'Body Fat' },
          { id: 'coach', icon: 'bot', label: 'AI Coach' },
          { id: 'sleep', icon: 'moon', label: 'Sleep' },
          { id: 'mood', icon: 'smile', label: 'Mood' },
          { id: 'supplements', icon: 'pill', label: 'Supplements' },
        ].map(item => (
          <div key={item.id} className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
            role="button" tabIndex={0} aria-current={activeTab === item.id ? 'page' : undefined}
            onClick={() => setActiveTab(item.id)}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveTab(item.id); } }}>
            <Icon name={item.icon} size={18} className="nav-icon" />
            <span className="nav-label">{item.label}</span>
            {item.badge && <span className="nav-badge">{item.badge}</span>}
          </div>
        ))}

        <div className="nav-section-label">Account</div>
        <div className={`nav-item ${activeTab === 'profile' ? 'active' : ''}`} role="button" tabIndex={0}
          aria-current={activeTab === 'profile' ? 'page' : undefined} onClick={() => setActiveTab('profile')}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveTab('profile'); } }}>
          <Icon name="user" size={18} className="nav-icon" />
          <span className="nav-label">Profile</span>
        </div>
        {isAdmin && (
          <div className={`nav-item ${activeTab === 'admin' ? 'active' : ''}`} role="button" tabIndex={0}
            aria-current={activeTab === 'admin' ? 'page' : undefined}
            onClick={() => { setActiveTab('admin'); fetchAdminStats(true); }}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveTab('admin'); fetchAdminStats(true); } }}>
            <Icon name="shield" size={18} className="nav-icon" />
            <span className="nav-label">Admin</span>
          </div>
        )}

        <div className="sidebar-bottom">
          <div className="score-card score-card-x" title={healthScoreTitle}>
            <div className="score-label">Health Score</div>
            <div className="score-x-row">
              <div className="score-number">{healthScore}</div>
              <div className="score-sub">{healthLabel}</div>
            </div>
            <div className="score-x-bars" aria-label="Calories versus goal, last 7 days">
              {weekBars.map((b, i) => (
                <span key={i} className={b.logged ? '' : 'is-empty'} style={{ height: `${b.h}%` }} title={`${b.day}: ${b.logged ? `${b.h}% of goal` : 'nothing logged'}`} />
              ))}
            </div>
            <div className="score-x-caption">Calories vs goal, last 7 days</div>
            <button type="button" className="score-x-link" onClick={() => setActiveTab('progress')}>View Details <Icon name="arrowRight" size={13} /></button>
          </div>
          {streak > 0 && (
            <div className="streak-card">
              <div className="streak-info">
                <div className="streak-lbl">Streak</div>
                <div className="streak-val">{streak} 🔥</div>
              </div>
              <div className="streak-dots">
                {[...Array(7)].map((_, i) => (
                  <div key={i} className={`streak-dot ${i >= streak ? 'off' : ''}`} title={i < streak ? `Day ${i + 1} ✓` : `Day ${i + 1}`}/>
                ))}
              </div>
            </div>
          )}
        </div>
      </nav>

      <header className="topnav topx">
        <div className="topnav-greeting">
          <h2>{greeting}, {currentUser?.split(' ')[0] || currentUser} {greetingEmoji}</h2>
          <p>&ldquo;{dailyQuote}&rdquo;</p>
        </div>
        <form className="topx-search" role="search" onSubmit={handleGlobalSearch}>
          <Icon name="search" size={17} />
          <input value={globalQuery} onChange={e => setGlobalQuery(e.target.value)}
            placeholder="Search for foods, activities, or ask AI..." aria-label="Search foods or ask the AI coach" maxLength={200} />
        </form>
        <div className="topnav-right">
          <button className="dark-mode-btn" onClick={() => setDarkMode(!darkMode)} title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'} aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}>
            {darkMode ? (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#F5C842" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>
              </svg>
            ) : (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#5B4FD4" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>
              </svg>
            )}
          </button>
          <div className="topnav-notif" style={{position:'relative'}}>
            <button
              className="dark-mode-btn"
              onClick={() => setShowNotifDropdown(p => !p)}
              title="Smart reminders"
              style={{position:'relative'}}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={unreadCount > 0 ? '#5B4FD4' : '#8888A0'}
                strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>
              </svg>
              {unreadCount > 0 && (
                <span style={{
                  position:'absolute', top:'4px', right:'4px',
                  width:'8px', height:'8px', borderRadius:'50%',
                  background:'#D85A30', border:'1.5px solid var(--bg,#fff)'
                }}/>
              )}
            </button>
            {showNotifDropdown && (
              <>
                <div onClick={() => setShowNotifDropdown(false)} style={{position:'fixed',inset:0,zIndex:999}}/>
                <div style={{
                  position:'absolute', top:'calc(100% + 8px)', right:0,
                  width:'280px', background: darkMode ? '#1a1a2e' : '#fff',
                  border: darkMode ? '1px solid rgba(255,255,255,.1)' : '1px solid #E4E4EC',
                  borderRadius:'14px', boxShadow:'0 8px 32px rgba(0,0,0,.15)',
                  zIndex:1000, overflow:'hidden'
                }}>
                  <div style={{padding:'12px 16px 8px', borderBottom: darkMode ? '1px solid rgba(255,255,255,.07)' : '1px solid #F0F0F4'}}>
                    <span style={{fontSize:'13px', fontWeight:'700', color: darkMode ? '#F0F0FF' : '#0A0A14'}}>Smart Reminders</span>
                    <span style={{fontSize:'11px', color:'var(--color-ink-secondary)', marginLeft:'6px'}}>{new Date().toLocaleDateString(dateLocale(),{weekday:'short',month:'short',day:'numeric'})}</span>
                  </div>
                  <div style={{maxHeight:'320px', overflowY:'auto'}}>
                    {smartReminders.map((r, i) => (
                      <div key={i} style={{
                        display:'flex', gap:'10px', alignItems:'flex-start',
                        padding:'10px 16px',
                        borderBottom: i < smartReminders.length - 1
                          ? (darkMode ? '1px solid rgba(255,255,255,.04)' : '1px solid #F7F7FA')
                          : 'none'
                      }}>
                        <span style={{
                          width:'32px', height:'32px', borderRadius:'10px', flexShrink:0,
                          background: r.color + '18', display:'flex', alignItems:'center',
                          justifyContent:'center', fontSize:'15px'
                        }}>{r.icon}</span>
                        <div>
                          <div style={{fontSize:'12px', fontWeight:'700', color: darkMode ? '#F0F0FF' : '#0A0A14', marginBottom:'2px'}}>{r.title}</div>
                          <div style={{fontSize:'11px', color:'var(--color-ink-secondary)', lineHeight:'1.4'}}>{r.desc}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
          <div className="topx-user">
            <button type="button" className="topx-user-btn" onClick={() => setShowUserMenu(v => !v)}
              aria-haspopup="menu" aria-expanded={showUserMenu} aria-label="Account menu">
              <span className="topnav-avatar">{(currentUser || '?').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}</span>
              <Icon name="chevronDown" size={15} />
            </button>
            {showUserMenu && (
              <>
                <div className="topx-menu-scrim" onClick={() => setShowUserMenu(false)} />
                <div className="topx-menu" role="menu">
                  <div className="topx-menu-name">{currentUser}</div>
                  <button type="button" role="menuitem" onClick={() => { setActiveTab('profile'); setShowUserMenu(false); }}><Icon name="user" size={16} /> Profile</button>
                  <button type="button" role="menuitem" onClick={() => { setDarkMode(!darkMode); setShowUserMenu(false); }}><Icon name={darkMode ? 'sun' : 'moon'} size={16} /> {darkMode ? 'Light mode' : 'Dark mode'}</button>
                  <button type="button" role="menuitem" className="is-danger" onClick={() => { setShowUserMenu(false); logout(); }}><Icon name="logout" size={16} /> Sign out</button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="main-content">
        {['dashboard', 'log', 'exercise'].includes(activeTab) && (
          <div className="topx-daterow">
            {!isToday && <button type="button" className="topx-today" onClick={goToToday}>Back to today</button>}
            <div className="topx-date">
              <button type="button" onClick={() => changeDate(-1)} aria-label="Previous day"><Icon name="chevronLeft" size={16} /></button>
              <span><Icon name="calendar" size={15} /> {new Date(`${selectedDate}T12:00:00`).toLocaleDateString(dateLocale(), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span>
              <button type="button" onClick={() => changeDate(1)} disabled={isToday} aria-label="Next day"><Icon name="chevronRight" size={16} /></button>
            </div>
          </div>
        )}

        {/* DASHBOARD — LifeOS 3.0 */}
        {activeTab === 'dashboard' && (
          <Dashboard
            d={{
              calories: totalCalories, calorieGoal: dailyGoal,
              protein: totalProtein, carbs: totalCarbs, fat: totalFat,
              proteinGoal, carbsGoal, fatGoal,
              burned: totalBurned, burnGoal: 500,
              water, waterGoal: 8,
              sleepHours: daySleep ? daySleep.hoursSlept : null, sleepGoal: 8,
              score: healthScore, scoreLabel: healthLabel, scoreTitle: healthScoreTitle,
              focus: dailyFocus,
              history: dailyHistory,
              weightLogs, bodyFatLogs,
              weight: latestWeight, bodyFat: latestBodyFat, units: profile.units,
              bmi, bmiLabel, bmiTone,
              foodLogs,
              foodPhotos,
              isToday, dateLabel: formatDateLabel(selectedDate),
              dateShort: new Date(`${selectedDate}T12:00:00`).toLocaleDateString(dateLocale(), { weekday: 'short', month: 'short', day: 'numeric' }),
              coachText: dashCoachText,
              coachPrompts, aiLoading,
              badges: dashBadges,
            }}
            on={{
              tab: setActiveTab,
              addWater: () => updateWater(w => w + 1),
              askCoach: openCoachWith,
            }}
          />
        )}

        {/* LOG FOOD */}
        {activeTab === 'log' && (
          <div className="tab-content">
            <div className="log-card">
              <h3 className="log-title">Search & Log Food</h3>
              <p className="log-sub">US foods from USDA plus packaged foods from 150+ countries. Type a name or a barcode.</p>
              <div className="meal-selector">
                {mealCategories.map(m => (
                  <button key={m.key} className={`meal-btn ${mealType === m.key ? 'meal-btn-active' : ''}`}
                    onClick={() => setMealType(m.key)}>{m.label}</button>
                ))}
              </div>
              <div className="search-row">
                <input className="search-input" aria-label="Search foods or enter a barcode" placeholder="Try: banana, paneer, Big Mac, or a barcode"
                  inputMode="search" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && searchFood()}/>
                <button className="search-btn" onClick={searchFood}>
                  {searching ? <span className="spinner"/> : '🔍'}
                </button>
              </div>
              {message && <div className="log-message">{message}</div>}
              {lastQuery && !searching && (() => {
                const mine = customFoods.filter(cf => cf.foodName && cf.foodName.toLowerCase().includes(lastQuery.toLowerCase())).slice(0, 3);
                return mine.length > 0 && (
                  <div className="my-food-hits" aria-label="Matching foods you created">
                    <span className="my-food-label">Your foods</span>
                    {mine.map(cf => (
                      <button key={cf.id} type="button" className="my-food-chip" onClick={() => logCustomFood(cf)}>
                        + {cf.foodName} · {Math.round(cf.calories)} kcal
                      </button>
                    ))}
                  </div>
                );
              })()}
              {lastQuery && !searching && (
                <div className="search-more">
                  {worldState === 'idle' && searchResults.length > 0 && (
                    <button type="button" className="search-more-btn" onClick={() => searchWorld()}>
                      <Icon name="search" size={14} /> Not here? Search packaged foods worldwide
                    </button>
                  )}
                  {worldState === 'loading' && <span className="search-more-note"><span className="spinner" /> Searching worldwide…</span>}
                  {worldState === 'done' && (
                    <button type="button" className="search-more-btn" onClick={() => addAsCustomFood(lastQuery)}>
                      <Icon name="plus" size={14} /> Can&apos;t find it? Add &ldquo;{lastQuery.slice(0, 40)}&rdquo; as your own food
                    </button>
                  )}
                </div>
              )}
              {searchResults.length > 0 && (
                <div className="search-results">
                  {searchResults.map((food) => {
                    const def = food.portions[0];
                    const m = portionMacros(food, def, 1);
                    const isOpen = picked && resultKey(picked.food) === resultKey(food);
                    return (
                      <div key={resultKey(food)} className={`result-item ${isOpen ? 'result-item-open' : ''}`}>
                        <div className="result-main">
                          <FoodThumb photo={foodPhotos[photoKey(food)]} size={46} />
                          <div className="result-left">
                            <p className="result-name">{food.name}</p>
                            <p className="result-macros">
                              {food.source === 'openfoodfacts' ? <span className="result-world" title="From Open Food Facts, a worldwide product database">World · </span> : null}
                              {food.brand ? <span className="result-brand">{food.brand} · </span> : null}
                              {def.label}: {m.calories} kcal · {m.protein}g P · {m.carbs}g C · {m.fat}g F
                            </p>
                          </div>
                          <button className="log-btn" aria-expanded={isOpen}
                            onClick={() => setPicked(isOpen ? null : { food, portionIdx: 0, qty: 1 })}>
                            {isOpen ? 'Close' : '+ Add'}
                          </button>
                        </div>
                        {isOpen && (() => {
                          const portion = food.portions[picked.portionIdx] || def;
                          const qtyNum = parseFloat(picked.qty);
                          const valid = Number.isFinite(qtyNum) && qtyNum > 0 && qtyNum <= 100;
                          const pm = valid ? portionMacros(food, portion, qtyNum) : null;
                          return (
                            <div className="portion-picker">
                              {foodPhotos[photoKey(food)] && (
                                <div className="portion-photo">
                                  <FoodThumb photo={foodPhotos[photoKey(food)]} size={72} />
                                  <PhotoCredit photo={foodPhotos[photoKey(food)]} />
                                </div>
                              )}
                              <label className="portion-field">
                                <span>Amount</span>
                                <input type="number" inputMode="decimal" min="0.25" max="100" step="0.25"
                                  className="search-input portion-qty" value={picked.qty}
                                  onChange={e => setPicked({ ...picked, qty: e.target.value })}/>
                              </label>
                              <label className="portion-field portion-field-grow">
                                <span>Serving</span>
                                <select className="search-input" value={picked.portionIdx}
                                  onChange={e => setPicked({ ...picked, portionIdx: parseInt(e.target.value, 10) })}>
                                  {food.portions.map((p, i) => <option key={i} value={i}>{p.label}</option>)}
                                </select>
                              </label>
                              <div className="portion-total" aria-live="polite">
                                {pm ? <>
                                  <strong>{pm.calories} kcal</strong>
                                  <span>{pm.protein}g protein · {pm.carbs}g carbs · {pm.fat}g fat · {pm.grams} g</span>
                                </> : <span>Enter an amount between 0.25 and 100</span>}
                              </div>
                              <button className="search-btn portion-log-btn" disabled={!pm}
                                onClick={() => logFood({
                                  name: food.brand ? `${food.name} (${food.brand})` : food.name,
                                  calories: pm.calories, protein: pm.protein, carbs: pm.carbs, fat: pm.fat,
                                  fdcId: food.fdcId, servingLabel: portion.label, quantity: qtyNum, grams: pm.grams,
                                  photo: foodPhotos[photoKey(food)],
                                })}>
                                Log to {mealCategories.find(c => c.key === mealType)?.label.replace(/^\S+\s/, '') || 'meal'}
                              </button>
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })}
                  <p className="result-source">
                    Nutrition data: USDA FoodData Central and <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener noreferrer">Open Food Facts</a> (ODbL) · Photos: <a href="https://unsplash.com/?utm_source=lifeos_health&utm_medium=referral" target="_blank" rel="noopener noreferrer">Unsplash</a> and <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener noreferrer">Open Food Facts</a>
                  </p>
                </div>
              )}
            </div>

            {/* CUSTOM FOODS */}
            <div className="log-card" id="custom-foods" style={{marginTop:'16px'}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:'12px'}}>
                <div>
                  <h3 className="log-title" style={{marginBottom:'2px'}}>My Custom Foods</h3>
                  <p className="log-sub">Foods you created with your own macros</p>
                </div>
                <button className="search-btn" style={{padding:'8px 14px',fontSize:'12px'}}
                  onClick={() => setShowCustomForm(!showCustomForm)}>+ Create</button>
              </div>
              {customFoodMsg && <div className="log-message">{customFoodMsg}</div>}
              {showCustomForm && (
                <div style={{background:'#F7F7FA',borderRadius:'12px',padding:'14px',marginBottom:'14px',border:'.5px solid #EBEBF0'}}>
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'8px',marginBottom:'8px'}}>
                    <input className="search-input" placeholder="Food name *" value={customFoodName} onChange={e=>setCustomFoodName(e.target.value)} style={{gridColumn:'1/-1'}}/>
                    <input type="number" className="search-input" placeholder="Calories *" value={customFoodCal} onChange={e=>setCustomFoodCal(e.target.value)}/>
                    <input type="number" className="search-input" placeholder="Protein (g)" value={customFoodProtein} onChange={e=>setCustomFoodProtein(e.target.value)}/>
                    <input type="number" className="search-input" placeholder="Carbs (g)" value={customFoodCarbs} onChange={e=>setCustomFoodCarbs(e.target.value)}/>
                    <input type="number" className="search-input" placeholder="Fat (g)" value={customFoodFat} onChange={e=>setCustomFoodFat(e.target.value)}/>
                    <input type="number" className="search-input" placeholder="Serving size" value={customFoodServing} onChange={e=>setCustomFoodServing(e.target.value)}/>
                  </div>
                  <div style={{display:'flex',gap:'8px'}}>
                    {['g','oz','ml','cup','tbsp','serving'].map(u=>(
                      <button key={u} onClick={()=>setCustomFoodUnit(u)}
                        style={{padding:'4px 10px',borderRadius:'8px',border:'.5px solid #DDDDE4',background:customFoodUnit===u?'#5B4FD4':'#fff',color:customFoodUnit===u?'#fff':'#555',fontSize:'11px',cursor:'pointer',fontWeight:customFoodUnit===u?'600':'400'}}>
                        {u}
                      </button>
                    ))}
                  </div>
                  <button className="log-btn" style={{marginTop:'10px',width:'100%',padding:'10px'}} onClick={saveCustomFood}>Save Custom Food</button>
                </div>
              )}
              {customFoods.length === 0 ? (
                <div className="empty-state"><span>🍱</span><p>No custom foods yet. Create one above!</p></div>
              ) : (
                <div className="search-results">
                  {customFoods.map(cf => (
                    <div key={cf.id} className="result-item">
                      <div className="result-left">
                        <p className="result-name">{cf.foodName}</p>
                        <p className="result-macros">{cf.calories} cal · {cf.protein}g P · {cf.carbs}g C · {cf.fat}g F · per {cf.servingSize}{cf.servingUnit}</p>
                      </div>
                      <div style={{display:'flex',gap:'6px'}}>
                        <button className="log-btn" onClick={()=>logCustomFood(cf)}>+ Log</button>
                        <button onClick={()=>deleteCustomFood(cf.id)}
                          className="delete-btn">🗑️</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="foodlog-card">
              <div className="foodlog-header">
                <h3 className="foodlog-title">{formatDateLabel(selectedDate)}'s Food Log</h3>
                <span className="foodlog-count">{foodLogs.length} items · {totalCalories} kcal</span>
              </div>
              {foodLogs.length === 0 ? (
                <div className="empty-state">
                  <span>🍽️</span>
                  <p>No food logged {isToday ? 'yet today' : 'on this day'}</p>
                </div>
              ) : (
                mealCategories.map(cat => {
                  const items = foodLogs.filter(f => f.mealType === cat.key);
                  if (items.length === 0) return null;
                  return (
                    <div key={cat.key} className="meal-section">
                      <div className="meal-section-header">
                        <span className="meal-section-name">{cat.label}</span>
                        <span className="meal-section-cal">{items.reduce((s,f)=>s+f.calories,0)} kcal</span>
                      </div>
                      {items.map(f => (
                        <div key={f.id} className="food-item">
                          <FoodThumb photo={foodPhotos[f.foodName]} size={40} />
                          <div style={{flex:1,minWidth:0}}>
                            <p className="food-item-name">{f.foodName}</p>
                            <p className="food-item-macros">{f.servingLabel ? `${f.quantity && f.quantity !== 1 ? `${f.quantity} × ` : ""}${f.servingLabel} · ` : ""}{Math.round(f.protein*10)/10}g P · {Math.round(f.carbs*10)/10}g C · {Math.round(f.fat*10)/10}g F</p>
                            {f.insight && f.insight !== 'A nutritious choice for your health!' && (
                              <p className="food-insight">✦ {f.insight}</p>
                            )}
                          </div>
                          <span className="food-item-cal">{f.calories}</span>
                          <button className="food-delete-btn" onClick={() => deleteFood(f.id)} aria-label={`Delete ${f.foodName}`}>🗑️</button>
                        </div>
                      ))}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* EXERCISE */}
        {activeTab === 'exercise' && (
          <div className="tab-content">
            <div className="log-card">
              <h3 className="log-title">💪 Log Exercise</h3>
              <p className="log-sub">Track workouts and see calories burned update your ring in real time</p>
              <div className="exercise-category-row">
                {exerciseCategories.map(cat => (
                  <button key={cat.key} className={`meal-btn ${exerciseCategory === cat.key ? 'meal-btn-active' : ''}`}
                    onClick={() => setExerciseCategory(cat.key)}>{cat.label}</button>
                ))}
              </div>
              <div className="exercise-input-row">
                <input className="search-input" placeholder="Exercise name (e.g. Morning Run, Bench Press...)"
                  value={exerciseName} onChange={e => setExerciseName(e.target.value)}/>
              </div>
              <div className="exercise-input-row" style={{marginTop:'10px'}}>
                <input type="number" className="search-input" placeholder="Duration (minutes)"
                  value={exerciseDuration} onChange={e => setExerciseDuration(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && logExercise()}/>
                <button className="search-btn" onClick={logExercise} style={{marginLeft:'10px'}}>+ Log</button>
              </div>
              {exerciseDuration > 0 && (
                <div className="exercise-preview">
                  ⚡ Estimated burn: <strong>{estimatedBurn} cal</strong> for {exerciseDuration} min of {exerciseCategory}
                </div>
              )}
            </div>
            {exerciseLogs.length > 0 ? (
              <div className="progress-card">
                <h3>Today's Workouts</h3>
                <div className="exercise-total">🔥 Total Burned Today: <strong style={{color:'#E8820C'}}>{totalBurned} cal</strong></div>
                <div className="weight-list">
                  {exerciseLogs.map(e => (
                    <div key={e.id} className="weight-item">
                      <div>
                        <div style={{fontSize:'13px',fontWeight:'600',color: darkMode ? '#F0F0FF' : '#0A0A14'}}>{e.exerciseName}</div>
                        <div style={{fontSize:'11px',color:'var(--color-ink-secondary)',marginTop:'2px'}}>{e.category} · {e.durationMinutes} min</div>
                      </div>
                      <span className="weight-val" style={{color:'#E8820C'}}>{e.caloriesBurned} cal</span>
                      <button onClick={() => deleteExercise(e.id)}
                        style={{background:'transparent',border:'none',color:'#E4E4EC',cursor:'pointer',fontSize:'14px'}}
                        onMouseOver={ev=>ev.target.style.color='#E85A5A'}
                        onMouseOut={ev=>ev.target.style.color='#E4E4EC'}>🗑️</button>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="progress-card">
                <div className="empty-state"><span>💪</span><p>No workouts logged today</p></div>
              </div>
            )}
          </div>
        )}

        {/* PROGRESS */}
        {activeTab === 'progress' && (
          <div className="tab-content">

            {/* ── ANALYTICS HEADER ── */}
            <div className="analytics-header">
              <div className="analytics-title-row">
                <div>
                  <div className="analytics-title">Analytics</div>
                  <div className="analytics-subtitle">Track your health journey</div>
                </div>
                <div className="range-tabs">
                  {['7D','30D','90D'].map(r => (
                    <button key={r}
                      className={`range-tab${chartRange === r ? ' range-tab-active' : ''}`}
                      onClick={() => setChartRange(r)}>{r}</button>
                  ))}
                </div>
              </div>
            </div>

            {/* ── SUMMARY STAT ROW ── */}
            <div className="analytics-summary-row">
              <div className="analytics-stat">
                <div className="analytics-stat-val">{foodLogs.length}</div>
                <div className="analytics-stat-label">Foods Logged</div>
              </div>
              <div className="analytics-stat analytics-stat-divider">
                <div className="analytics-stat-val" style={{color:'var(--color-primary-text)'}}>{totalCalories}</div>
                <div className="analytics-stat-label">Calories</div>
              </div>
              <div className="analytics-stat analytics-stat-divider">
                <div className="analytics-stat-val" style={{color:'var(--text-green)'}}>{totalProtein}g</div>
                <div className="analytics-stat-label">Protein</div>
              </div>
              <div className="analytics-stat analytics-stat-divider">
                <div className="analytics-stat-val" style={{color:'var(--text-orange)'}}>🔥{streak}</div>
                <div className="analytics-stat-label">Day Streak</div>
              </div>
            </div>

            {/* ── CALORIE TREND ── */}
            <div className="analytics-card">
              <div className="analytics-card-header">
                <div>
                  <div className="analytics-card-title">📊 Calorie Trend</div>
                  <div className="analytics-card-sub">Daily intake — last {chartRange === '7D' ? '7' : chartRange === '30D' ? '30' : '90'} days</div>
                </div>
                <div className="analytics-card-badge">{loggedDays} of {rangeDays} days logged</div>
              </div>
              {loggedDays === 0 ? (
                <div className="empty-state"><span>📊</span><p>Log food to see your trend</p></div>
              ) : (
                <ResponsiveContainer width="100%" height={200}>
                  <AreaChart data={historyInRange}>
                    <defs>
                      <linearGradient id="calGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#5B4FD4" stopOpacity={0.15}/>
                        <stop offset="95%" stopColor="#5B4FD4" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-light)" vertical={false}/>
                    <XAxis dataKey="day" tick={{fontSize:10,fill:'var(--color-ink-tertiary)'}} axisLine={false} tickLine={false}
                      interval={Math.max(0, Math.floor(historyInRange.length / 6))}/>
                    <YAxis tick={{fontSize:10,fill:'var(--color-ink-tertiary)'}} axisLine={false} tickLine={false} width={40}
                      domain={[0, dataMax => Math.ceil(Math.max(dataMax || 0, dailyGoal) * 1.1 / 100) * 100]}/>
                    <Tooltip {...tooltipStyle}
                      formatter={(v) => [`${v} cal`, 'Calories']}
                      labelFormatter={(label, payload) => payload?.[0]?.payload?.date || label}/>
                    <ReferenceLine y={dailyGoal} stroke="#1D9E75" strokeDasharray="4 4"
                      label={{ value: `Goal ${dailyGoal}`, position: 'insideTopRight', fontSize: 10, fill: '#1D9E75' }}/>
                    <Area type="monotone" dataKey="calories" stroke="#5B4FD4" strokeWidth={2.5}
                      fill="url(#calGrad)" dot={{ r: 2.5, fill: '#5B4FD4' }} activeDot={{r:5,fill:'#5B4FD4'}} name="Calories"/>
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* ── MACRO DONUT ── */}
            <div className="analytics-card">
              <div className="analytics-card-header">
                <div>
                  <div className="analytics-card-title">🥧 Macro Breakdown</div>
                  <div className="analytics-card-sub">Today's distribution</div>
                </div>
              </div>
              {totalCalories === 0 ? (
                <div className="empty-state"><span>🥧</span><p>Log food to see macros</p></div>
              ) : (
                <div className="macro-donut-layout">
                  <ResponsiveContainer width={160} height={160}>
                    <PieChart>
                      <Pie data={pieData} cx="50%" cy="50%" innerRadius={48} outerRadius={72}
                        paddingAngle={3} dataKey="value" startAngle={90} endAngle={-270}>
                        {pieData.map((_, i) => <Cell key={i} fill={pieColors[i]}/>)}
                      </Pie>
                      <Tooltip
                        formatter={(v, n, p) => [`${p.payload.grams}g (${v} cal)`, n]}
                        contentStyle={{background:'var(--color-surface)',border:'.5px solid var(--color-border)',borderRadius:'12px',fontSize:'12px'}}/>
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="macro-donut-legend">
                    {pieData.map((m, i) => (
                      <div key={m.name} className="macro-legend-row">
                        <div className="macro-legend-dot" style={{background:pieColors[i]}}/>
                        <div className="macro-legend-info">
                          <div className="macro-legend-name">{m.name}</div>
                          <div className="macro-legend-val">{m.grams}g · {m.pct}%</div>
                        </div>
                        <div className="macro-legend-bar-wrap">
                          <div className="macro-legend-bar" style={{width:`${m.pct}%`,background:pieColors[i]}}/>
                        </div>
                      </div>
                    ))}
                    <div className="macro-total-pill">
                      <span className="macro-total-label">Total</span>
                      <span className="macro-total-val">{totalCalories} kcal</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* ── WEEKLY MULTI-MACRO CHART ── */}
            <div className="analytics-card">
              <div className="analytics-card-header">
                <div>
                  <div className="analytics-card-title">💪 Macro Trends</div>
                  <div className="analytics-card-sub">Protein · Carbs · Fat — last {chartRange === '7D' ? '7' : chartRange === '30D' ? '30' : '90'} days</div>
                </div>
                <div className="chart-legend-pills">
                  <span className="legend-pill" style={{background:'rgba(91,79,212,.1)',color:'#5B4FD4'}}>P</span>
                  <span className="legend-pill" style={{background:'rgba(29,158,117,.1)',color:'#1D9E75'}}>C</span>
                  <span className="legend-pill" style={{background:'rgba(232,130,12,.1)',color:'#E8820C'}}>F</span>
                </div>
              </div>
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={historyInRange}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-light)" vertical={false}/>
                  <XAxis dataKey="day" tick={{fontSize:10,fill:'var(--color-ink-tertiary)'}} axisLine={false} tickLine={false}/>
                  <YAxis tick={{fontSize:10,fill:'var(--color-ink-tertiary)'}} axisLine={false} tickLine={false} width={28}/>
                  <Tooltip {...tooltipStyle}/>
                  <Line type="monotone" dataKey="protein" stroke="#5B4FD4" strokeWidth={2} dot={{ r: 2 }} activeDot={{r:4}} name="Protein (g)"/>
                  <Line type="monotone" dataKey="carbs" stroke="#1D9E75" strokeWidth={2} dot={{ r: 2 }} activeDot={{r:4}} name="Carbs (g)"/>
                  <Line type="monotone" dataKey="fat" stroke="#E8820C" strokeWidth={2} dot={{ r: 2 }} activeDot={{r:4}} name="Fat (g)"/>
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* ── WEIGHT TREND ── */}
            {weightLogs.length > 1 && (
              <div className="analytics-card">
                <div className="analytics-card-header">
                  <div>
                    <div className="analytics-card-title">⚖️ Weight Trend</div>
                    <div className="analytics-card-sub">Your journey over time</div>
                  </div>
                  <div className={`weight-delta-badge ${weightLogs[0].weightLbs <= weightLogs[weightLogs.length-1].weightLbs ? 'weight-delta-down' : 'weight-delta-up'}`}>
                    {weightLogs[0].weightLbs <= weightLogs[weightLogs.length-1].weightLbs
                      ? `📉 −${fmtWeight(weightLogs[weightLogs.length-1].weightLbs - weightLogs[0].weightLbs, profile.units)}`
                      : `📈 +${fmtWeight(weightLogs[0].weightLbs - weightLogs[weightLogs.length-1].weightLbs, profile.units)}`}
                  </div>
                </div>
                <ResponsiveContainer width="100%" height={180}>
                  <AreaChart data={[...weightLogs].reverse().slice(-(chartRange === '7D' ? 7 : chartRange === '30D' ? 30 : 90)).map(w => ({
                    date: shortDate(w.date),
                    weight: weightIn(w.weightLbs, profile.units)
                  }))}>
                    <defs>
                      <linearGradient id="weightGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#1D9E75" stopOpacity={0.15}/>
                        <stop offset="95%" stopColor="#1D9E75" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-light)" vertical={false}/>
                    <XAxis dataKey="date" tick={{fontSize:10,fill:'var(--color-ink-tertiary)'}} axisLine={false} tickLine={false}/>
                    <YAxis tick={{fontSize:10,fill:'var(--color-ink-tertiary)'}} axisLine={false} tickLine={false} domain={['dataMin - 2','dataMax + 2']} width={36}/>
                    <Tooltip {...tooltipStyle}/>
                    <Area type="monotone" dataKey="weight" stroke="#1D9E75" strokeWidth={2.5}
                      fill="url(#weightGrad)" dot={false} activeDot={{r:5,fill:'#1D9E75'}} name={`Weight (${weightUnit(profile.units)})`}/>
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* ── GOAL PROGRESS ── */}
            <div className="analytics-card">
              <div className="analytics-card-header">
                <div className="analytics-card-title">🎯 Today's Goals</div>
              </div>
              {[
                {label:'Calories',val:totalCalories,goal:dailyGoal,unit:'cal',color:'var(--color-primary-text)'},
                {label:'Protein',val:totalProtein,goal:proteinGoal,unit:'g',color:'#5B4FD4'},
                {label:'Carbs',val:totalCarbs,goal:carbsGoal,unit:'g',color:'var(--text-green)'},
                {label:'Fat',val:totalFat,goal:fatGoal,unit:'g',color:'var(--text-orange)'},
              ].map(item => {
                const pct = Math.min(Math.round((item.val / item.goal) * 100), 100);
                return (
                  <div key={item.label} className="goal-bar-row">
                    <div className="goal-bar-meta">
                      <span className="goal-bar-name">{item.label}</span>
                      <span className="goal-bar-nums">{item.val} / {item.goal}{item.unit}</span>
                      <span className="goal-bar-pct" style={{color:item.color}}>{pct}%</span>
                    </div>
                    <div className="goal-bar-track">
                      <div className="goal-bar-fill" style={{width:`${pct}%`,background:item.color}}/>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ── LOG WEIGHT ── */}
            <div className="analytics-card">
              <div className="analytics-card-header">
                <div className="analytics-card-title">⚖️ Log Weight</div>
              </div>
              <div className="weight-input-row">
                <input type="number" inputMode="decimal" className="weight-input" aria-label={`Weight in ${weightUnit(profile.units)}`} placeholder={`Enter weight (${weightUnit(profile.units)})`}
                  value={weightLbs} onChange={e => setWeightLbs(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && logWeight()}/>
                <button className="weight-log-btn" onClick={logWeight}>Log</button>
              </div>
              {weightLogs.length === 0 ? (
                <div className="empty-state"><span>⚖️</span><p>No weight logged yet</p></div>
              ) : (
                <div className="weight-list">
                  {weightLogs.slice(0,5).map(w => (
                    <div key={w.id} className="weight-item">
                      <span className="weight-date">{shortDate(w.date)}</span>
                      <span className="weight-val">{fmtWeight(w.weightLbs, profile.units)}</span>
                      <button onClick={() => deleteWeight(w.id)}
                        className="weight-delete-btn"
                        onMouseOver={e=>e.currentTarget.style.color='var(--color-danger)'}
                        onMouseOut={e=>e.currentTarget.style.color='var(--color-border)'}>🗑️</button>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>
        )}

        {/* ACHIEVEMENTS */}
        {activeTab === 'achievements' && (
          <div className="tab-content">
            <div className="progress-card">
              <h3>🏆 Achievements</h3>
              <p className="tab-sub-label">{unlockedCount} of {achievements.length} unlocked</p>
              <div className="achievements-progress-bar">
                <div className="achievements-progress-fill" style={{width:`${(unlockedCount/achievements.length)*100}%`}}/>
              </div>
              <div className="tab-micro-label" style={{textAlign:'right'}}>{Math.round((unlockedCount/achievements.length)*100)}% complete</div>
            </div>
            <div className="achievements-grid">
              {achievements.map(a => (
                <div key={a.id} className={`achievement-card ${a.unlocked ? 'unlocked' : 'locked'}`}
                  style={a.unlocked ? {borderColor:a.border,background:a.bg} : {}}>
                  <div className="achievement-icon" style={a.unlocked ? {background:a.bg,border:`1px solid ${a.border}`} : {}}>
                    {a.unlocked ? a.icon : '🔒'}
                  </div>
                  <div className="achievement-info">
                    <div className="achievement-title" style={a.unlocked ? {color:a.color} : {}}>{a.title}</div>
                    <div className="achievement-desc">{a.desc}</div>
                  </div>
                  {a.unlocked && <div className="achievement-check">✓</div>}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* BODY FAT */}
        {activeTab === 'bodyfat' && (
          <div className="tab-content">
            <div className="log-card">
              <h3 className="log-title">📏 Body Fat Calculator</h3>
              <p className="log-sub">Uses the U.S. Navy method — just a tape measure, no photos needed or stored.</p>
              <div className="profile-grid">
                <div className="profile-field"><label htmlFor="bf-waist">Waist ({lengthUnit(profile.units)})</label>
                  <input id="bf-waist" type="number" inputMode="decimal" className="profile-input" placeholder={isMetric(profile.units) ? 'e.g. 86' : 'e.g. 34'}
                    value={waistInches} onChange={e => setWaistInches(e.target.value)}/></div>
                <div className="profile-field"><label htmlFor="bf-neck">Neck ({lengthUnit(profile.units)})</label>
                  <input id="bf-neck" type="number" inputMode="decimal" className="profile-input" placeholder={isMetric(profile.units) ? 'e.g. 38' : 'e.g. 15'}
                    value={neckInches} onChange={e => setNeckInches(e.target.value)}/></div>
                {profile.sex === 'female' && (
                  <div className="profile-field"><label htmlFor="bf-hip">Hip ({lengthUnit(profile.units)})</label>
                    <input id="bf-hip" type="number" inputMode="decimal" className="profile-input" placeholder={isMetric(profile.units) ? 'e.g. 97' : 'e.g. 38'}
                      value={hipInches} onChange={e => setHipInches(e.target.value)}/></div>
                )}
              </div>
              <button className="profile-save-btn" onClick={logBodyFat}>Calculate & Log</button>
              {bodyFatError && <p className="form-error" role="alert">{bodyFatError}</p>}
              <p className="log-sub" style={{marginTop:'10px'}}>
                Uses your profile height ({fmtHeight(profile.heightFeet, profile.heightInches, profile.units)}) and sex. The Navy method is an estimate, typically within 3-4 percentage points.
              </p>
            </div>

            {bodyFatLogs.length > 0 && (
              <div className="progress-card">
                <h3>Latest Reading</h3>
                <div style={{textAlign:'center',padding:'12px 0'}}>
                  <div className="bf-reading-val">{bodyFatLogs[0].bodyFatPercent}%</div>
                  <div className="bf-reading-cat">
                    {getBodyFatCategory(bodyFatLogs[0].bodyFatPercent, profile.sex)}
                  </div>
                </div>
              </div>
            )}

            <div className="progress-card">
              <h3>History</h3>
              {bodyFatLogs.length === 0 ? (
                <div className="empty-state"><span>📏</span><p>No body fat readings yet</p></div>
              ) : (
                <div className="weight-list">
                  {bodyFatLogs.map(b => (
                    <div key={b.id} className="weight-item">
                      <span className="weight-date">{shortDate(b.date)}</span>
                      <span className="weight-val">{b.bodyFatPercent}%</span>
                      <button onClick={() => deleteBodyFat(b.id)} className="delete-btn">🗑️</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* AI COACH */}
        {activeTab === 'coach' && (
          <div className="tab-content">

            {/* ── COACH HERO ── */}
            <div className="coach-hero">
              <div className="coach-hero-left">
                <div className="coach-avatar">🤖</div>
                <div>
                  <div className="coach-hero-title">AI Health Coach</div>
                  <div className="coach-hero-sub">{coachSource === 'basic' ? 'Basic tips mode (AI temporarily unavailable)' : 'Powered by Gemini AI'}</div>
                </div>
              </div>
              <div className="coach-hero-score">
                <div className="coach-score-num">{healthScore}</div>
                <div className="coach-score-label">Health Score</div>
              </div>
            </div>

            {/* ── INSIGHT CHIPS ── */}
            <div className="coach-insights">
              <div className={`coach-insight-chip ${caloriePercent >= 90 && caloriePercent <= 110 ? 'chip-green' : caloriePercent > 110 ? 'chip-orange' : 'chip-purple'}`}>
                {caloriePercent >= 90 && caloriePercent <= 110 ? '✅' : caloriePercent > 110 ? '⚠️' : '📊'}
                <span>{Math.round(caloriePercent)}% of calorie goal</span>
              </div>
              <div className={`coach-insight-chip ${totalProtein >= proteinGoal ? 'chip-green' : 'chip-purple'}`}>
                {totalProtein >= proteinGoal ? '💪' : '🥩'}
                <span>{totalProtein}g / {proteinGoal}g protein</span>
              </div>
              {streak > 0 && (
                <div className="coach-insight-chip chip-orange">
                  🔥<span>{streak} day streak</span>
                </div>
              )}
            </div>

            {/* ── CONTEXT GRID ── */}
            <div className="coach-context">
              <div className="coach-context-item">
                <span className="coach-ctx-icon">🎯</span>
                <div className="coach-ctx-body">
                  <div className="coach-ctx-label">Goal</div>
                  <div className="coach-ctx-val">{profile.goal === 'lose' ? 'Lose Weight' : profile.goal === 'gain' ? 'Gain Muscle' : 'Maintain'}</div>
                </div>
              </div>
              <div className="coach-context-item">
                <span className="coach-ctx-icon">🔥</span>
                <div className="coach-ctx-body">
                  <div className="coach-ctx-label">Calories</div>
                  <div className="coach-ctx-val">{totalCalories} / {dailyGoal}</div>
                </div>
              </div>
              <div className="coach-context-item">
                <span className="coach-ctx-icon">💪</span>
                <div className="coach-ctx-body">
                  <div className="coach-ctx-label">Protein</div>
                  <div className="coach-ctx-val">{totalProtein}g / {proteinGoal}g</div>
                </div>
              </div>
              <div className="coach-context-item">
                <span className="coach-ctx-icon">🏃</span>
                <div className="coach-ctx-body">
                  <div className="coach-ctx-label">Burned</div>
                  <div className="coach-ctx-val">{totalBurned} cal</div>
                </div>
              </div>
            </div>

            {/* ── CHAT PANEL ── */}
            <div className="coach-chat-panel">
              {/* Chat header bar */}
              <div className="chat-header-bar">
                <div className="chat-header-left">
                  <div className="chat-header-avatar">🤖</div>
                  <div>
                    <div className="chat-header-name">AI Coach</div>
                    <div className="chat-header-status"><span className="chat-status-dot" style={coachSource === 'basic' ? { background: '#d97706', boxShadow: '0 0 0 3px rgba(217,119,6,.18)' } : undefined}/>{coachSource === 'basic' ? 'Basic tips mode (AI unavailable right now)' : 'Powered by Gemini'}</div>
                  </div>
                </div>
                {chatHistory.length > 0 && (
                  <button className="chat-clear-btn" onClick={() => setChatHistory([])} title="Clear conversation">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>
                    </svg>
                    Clear
                  </button>
                )}
              </div>

              <div className="chat-messages" id="chatMessages">
                {chatHistory.length === 0 && (
                  <div className="chat-welcome">
                    <div className="chat-welcome-stats">
                      <div className="chat-stat-chip">🔥 {totalCalories} cal</div>
                      <div className="chat-stat-chip">💪 {totalProtein}g protein</div>
                      <div className="chat-stat-chip">⚡ {streak} day streak</div>
                    </div>
                    <div className="chat-welcome-title">Hi {currentUser?.split(' ')[0] || currentUser}! What can I help with?</div>
                    <div className="chat-welcome-sub">I have full context of your stats, goals, and history. Ask me anything.</div>
                    <div className="quick-prompts">
                      {[
                        `Am I on track for my ${profile.goal === 'lose' ? 'weight loss' : profile.goal === 'gain' ? 'muscle gain' : 'maintenance'} goal today?`,
                        totalCalories < dailyGoal * 0.5 ? 'What should I eat to hit my calorie goal?' : 'How can I balance my remaining macros?',
                        totalProtein < proteinGoal ? `I need ${proteinGoal - totalProtein}g more protein — what should I eat?` : 'What high-protein snacks do you recommend?',
                        streak > 2 ? `I have a ${streak}-day streak — how do I keep it going?` : 'How do I build a consistent healthy routine?',
                        'Give me a quick workout for today',
                        "What's a healthy meal I can make tonight?",
                      ].map((p, i) => (
                        <button key={i} className="quick-prompt-btn" onClick={() => askAiCoach(p)}>{p}</button>
                      ))}
                    </div>
                  </div>
                )}
                {chatHistory.map((msg, i) => (
                  <div key={i} className={`chat-msg ${msg.role === 'user' ? 'chat-msg-user' : 'chat-msg-ai'}`}>
                    {msg.role === 'ai' && <div className="chat-ai-avatar">🤖</div>}
                    <div className={`chat-bubble ${msg.role === 'user' ? 'chat-bubble-user' : 'chat-bubble-ai'}`}>
                      {msg.text.split('\n').map((line, li) => (
                        <span key={li}>
                          {line.split(/(\*\*[^*]+\*\*)/).map((part, pi) =>
                            part.startsWith('**') && part.endsWith('**')
                              ? <strong key={pi}>{part.slice(2,-2)}</strong>
                              : part
                          )}
                          {li < msg.text.split('\n').length - 1 && <br/>}
                        </span>
                      ))}
                      {msg.proposal && (
                        <CoachFoodCard proposal={msg.proposal} mealCategories={mealCategories}
                          onToggleItem={k => toggleProposalItem(i, k)}
                          onMealChange={m => updateProposal(i, { meal: m })}
                          onLog={() => logProposal(i)} />
                      )}
                    </div>
                  </div>
                ))}
                {aiLoading && (
                  <div className="chat-msg chat-msg-ai">
                    <div className="chat-ai-avatar">🤖</div>
                    <div className="chat-bubble chat-bubble-ai">
                      <span className="chat-typing"><span/><span/><span/></span>
                      {coachSlow && <span className="chat-waking" style={{ display: 'block', marginTop: 6, fontSize: 12, opacity: 0.75 }}>Waking up the server, this can take up to a minute...</span>}
                    </div>
                  </div>
                )}
              </div>

              {chatHistory.length > 0 && (
                <div className="coach-suggestion-chips">
                  {[
                    'Tell me more',
                    totalCalories < dailyGoal ? 'What should I eat next?' : 'How did I do today?',
                    'Give me a workout',
                    'Analyze my macros'
                  ].map((s,i) => (
                    <button key={i} className="suggestion-chip" onClick={() => askAiCoach(s)}>{s}</button>
                  ))}
                </div>
              )}

              <div className="chat-input-row">
                <input className="chat-input" placeholder="Ask your AI coach anything..."
                  value={aiMessage} onChange={e => setAiMessage(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && !aiLoading && askAiCoach()}/>
                <button className="chat-send-btn" aria-label="Send message" onClick={askAiCoach} disabled={aiLoading || !aiMessage.trim()}>
                  {aiLoading ? <span className="chat-spinner"/> : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>}
                </button>
              </div>
            </div>

          </div>
        )}

        {/* PROFILE */}
        {activeTab === 'admin' && isAdmin && (
          <AdminDashboard stats={adminStats} loading={adminLoading} error={adminError}
            onRefresh={() => fetchAdminStats(true)} />
        )}

        {activeTab === 'profile' && (
          <div className="tab-content">
            <div className="profile-card">
              <h3 className="profile-title">My Profile</h3>
              <p className="profile-sub">Your stats power your personalized calorie goal</p>
              <div className="profile-goal-banner">
                <span className="profile-goal-label">Your Daily Calorie Goal</span>
                <span className="profile-goal-num">{dailyGoal}</span>
                <span className="profile-goal-sub">
                  {profile.goal==='lose'?'🔥 Weight Loss':profile.goal==='gain'?'💪 Muscle Gain':'⚖️ Maintain Weight'}
                </span>
              </div>
              <div className="profile-grid">
                <div className="profile-field-full"><label id="prof-units">Units</label>
                  <UnitsToggle id="prof-units" units={profile.units} onChange={changeUnits} /></div>
                <div className="profile-field"><label htmlFor="prof-age">Age</label>
                  <input id="prof-age" type="number" className="profile-input" value={profile.age} onChange={e=>setProfile({...profile,age:parseInt(e.target.value)||0})}/></div>
                <div className="profile-field"><label htmlFor="prof-weight">Weight ({weightUnit(profile.units)})</label>
                  <ConvertedNumberInput id="prof-weight" className="profile-input" step="0.1" value={profile.weightLbs}
                    toDisplay={v => isMetric(profile.units) ? lbToKg(v) : v} fromDisplay={n => isMetric(profile.units) ? kgToLb(n) : n}
                    onValue={v => setProfile(p => ({ ...p, weightLbs: Math.round(v * 10) / 10 }))} /></div>
                {isMetric(profile.units) ? (
                  <div className="profile-field"><label htmlFor="prof-cm">Height (cm)</label>
                    <ConvertedNumberInput id="prof-cm" className="profile-input" decimals={0} value={profile.heightFeet * 12 + profile.heightInches}
                      toDisplay={inToCm} fromDisplay={cmToIn} onValue={v => setProfile(p => ({ ...p, ...ftInFromInches(v) }))} /></div>
                ) : (<>
                  <div className="profile-field"><label htmlFor="prof-ft">Height (feet)</label>
                    <input id="prof-ft" type="number" className="profile-input" value={profile.heightFeet} onChange={e=>setProfile({...profile,heightFeet:parseInt(e.target.value)||0})}/></div>
                  <div className="profile-field"><label htmlFor="prof-in">Height (inches)</label>
                    <input id="prof-in" type="number" className="profile-input" value={profile.heightInches} onChange={e=>setProfile({...profile,heightInches:parseInt(e.target.value)||0})}/></div>
                </>)}
              </div>
              <div className="profile-field-full"><label>Sex</label>
                <div className="profile-options">
                  {['male','female'].map(s=>(
                    <button key={s} className={`profile-option ${profile.sex===s?'profile-option-active':''}`}
                      onClick={()=>setProfile({...profile,sex:s})}>{s==='male'?'♂ Male':'♀ Female'}</button>
                  ))}
                </div>
              </div>
              <div className="profile-field-full"><label>Activity Level</label>
                <div className="profile-options">
                  {[{val:'sedentary',label:'🪑 Sedentary'},{val:'light',label:'🚶 Light'},{val:'moderate',label:'🏃 Moderate'},{val:'active',label:'⚡ Active'},{val:'veryactive',label:'🔥 Very Active'}].map(a=>(
                    <button key={a.val} className={`profile-option ${profile.activity===a.val?'profile-option-active':''}`}
                      onClick={()=>setProfile({...profile,activity:a.val})}>{a.label}</button>
                  ))}
                </div>
              </div>
              <div className="profile-field-full"><label>Goal</label>
                <div className="profile-options">
                  {[{val:'lose',label:'🔥 Lose Weight'},{val:'maintain',label:'⚖️ Maintain'},{val:'gain',label:'💪 Gain Muscle'}].map(g=>(
                    <button key={g.val} className={`profile-option ${profile.goal===g.val?'profile-option-active':''}`}
                      onClick={()=>setProfile({...profile,goal:g.val})}>{g.label}</button>
                  ))}
                </div>
              </div>
              <div className="profile-field-full" style={{marginTop:'8px'}}>
  <label>Meal Reminders</label>
  <div className="notif-settings-card">
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'12px'}}>
      <div>
        <div className="notif-settings-title">Meal reminders</div>
        <div className="tab-micro-label">
          {notifPermission === 'granted' ? 'On: one reminder per meal (8-10 AM, 12-2 PM, 6-8 PM) while LifeOS is open, only if that meal isn\'t logged.'
            : notifPermission === 'denied' ? 'Blocked in your browser settings. Allow notifications for this site to turn them on.'
            : notifPermission === 'unsupported' ? 'Not supported in this browser.'
            : 'A nudge if breakfast, lunch or dinner isn\'t logged.'}
        </div>
      </div>
      {notifPermission === 'default' && (
        <button onClick={enableReminders} className="notif-enable-btn">Enable</button>
      )}
      {notifPermission === 'granted' && <span className="notif-enable-btn" aria-label="Reminders enabled">✅ On</span>}
    </div>
  </div>
</div>
              <button className="profile-save-btn" onClick={saveProfile}>{profileSaved ? '✅ Saved!' : 'Save Profile'}</button>
              {profileError && <p className="form-error" role="alert">{profileError}</p>}
            </div>
            <AccountData api={API} token={token} onDeleted={() => { logout(); setAuthMessage('Your account and all your data were deleted.'); }} />
          </div>
        )}

        {/* SLEEP TRACKER */}
        {activeTab === 'sleep' && (
          <div className="tab-content">
            <div className="log-card">
              <h3 className="log-title">😴 Sleep Tracker</h3>
              <p className="log-sub">Track your sleep quality and patterns for better recovery</p>
              <div className="profile-grid">
                <div className="profile-field"><label>Hours Slept *</label>
                  <input type="number" step="0.5" className="profile-input" placeholder="e.g. 7.5"
                    value={sleepHours} onChange={e=>setSleepHours(e.target.value)}/></div>
                <div className="profile-field"><label>Bedtime</label>
                  <input type="time" className="profile-input" aria-label="Bedtime"
                    value={sleepBedtime} onChange={e=>setSleepBedtime(e.target.value)}/></div>
                <div className="profile-field"><label>Wake Time</label>
                  <input type="time" className="profile-input" aria-label="Wake time"
                    value={sleepWakeTime} onChange={e=>setSleepWakeTime(e.target.value)}/></div>
              </div>
              <div className="profile-field-full" style={{marginTop:'8px'}}><label>Sleep Quality</label>
                <div className="profile-options" style={{flexWrap:'wrap'}}>
                  {[{val:'poor',label:'😣 Poor'},{val:'fair',label:'😐 Fair'},{val:'good',label:'😊 Good'},{val:'great',label:'😴 Great'},{val:'excellent',label:'⭐ Excellent'}].map(q=>(
                    <button key={q.val} className={`profile-option ${sleepQuality===q.val?'profile-option-active':''}`}
                      onClick={()=>setSleepQuality(q.val)}>{q.label}</button>
                  ))}
                </div>
              </div>
              <div className="profile-field-full" style={{marginTop:'8px'}}><label>Notes (optional)</label>
                <input className="search-input" placeholder="Anything that affected your sleep?"
                  value={sleepNotes} onChange={e=>setSleepNotes(e.target.value)}/></div>
              {sleepMsg && <div className="log-message">{sleepMsg}</div>}
              <button className="profile-save-btn" onClick={logSleep}>Log Sleep</button>
            </div>
            {sleepLogs.length > 0 && (
              <div className="progress-card">
                <h3>😴 Sleep History</h3>
                <div className="stat-tile-row">
                  <div className="stat-tile stat-tile-purple">
                    <div className="stat-tile-val">{(sleepLogs.slice(0,7).reduce((s,l)=>s+l.hoursSlept,0)/Math.min(sleepLogs.length,7)).toFixed(1)}</div>
                    <div className="stat-tile-label">Avg Hours</div>
                  </div>
                  <div className="stat-tile stat-tile-green">
                    <div className="stat-tile-val">{sleepLogs.length}</div>
                    <div className="stat-tile-label">Days Logged</div>
                  </div>
                  <div className="stat-tile stat-tile-orange">
                    <div className="stat-tile-val">{sleepLogs[0]?.hoursSlept}h</div>
                    <div className="stat-tile-label">Last Night</div>
                  </div>
                </div>
                <div className="weight-list">
                  {sleepLogs.slice(0,10).map(s => (
                    <div key={s.id} className="weight-item">
                      <div>
                        <div style={{fontSize:'13px',fontWeight:'600'}}>{s.hoursSlept}h · {s.quality}</div>
                        <div className="tab-micro-label">
                          {shortDate(s.date)}
                          {s.bedtime && ` · ${s.bedtime}–${s.wakeTime}`}
                        </div>
                      </div>
                      <div style={{display:'flex',alignItems:'center',gap:'10px'}}>
                        <span className={`sleep-badge ${s.hoursSlept>=7?'sleep-badge-good':'sleep-badge-short'}`}>
                          {s.hoursSlept>=7?'✅ Good':'⚠️ Short'}
                        </span>
                        <button onClick={()=>deleteSleep(s.id)} className="delete-btn">🗑️</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* MOOD TRACKER */}
        {activeTab === 'mood' && (
          <div className="tab-content">
            <div className="log-card">
              <h3 className="log-title">😊 Mood Tracker</h3>
              <p className="log-sub">Track your emotional wellbeing alongside your physical health</p>
              <div style={{marginBottom:'16px'}}>
                <label className="mood-slider-label">How are you feeling today? ({moodScore}/10)</label>
                <div style={{display:'flex',alignItems:'center',gap:'12px'}}>
                  <span style={{fontSize:'28px'}}>{['','😭','😢','😟','😕','😐','🙂','😊','😄','🤩','🥳'][moodScore]}</span>
                  <input type="range" min="1" max="10" value={moodScore} aria-label="Mood from 1 to 10"
                    onChange={e=>setMoodScore(parseInt(e.target.value))}
                    style={{flex:1,accentColor:'var(--color-primary)',height:'6px',cursor:'pointer'}}/>
                  <span style={{fontSize:'16px',fontWeight:'700',color:'var(--color-primary-text)',minWidth:'20px'}}>{moodScore}</span>
                </div>
              </div>
              <div className="profile-field-full"><label>Energy Level</label>
                <div className="profile-options">
                  {[{val:'low',label:'🪫 Low'},{val:'medium',label:'⚡ Medium'},{val:'high',label:'🔋 High'},{val:'very_high',label:'🚀 Very High'}].map(e=>(
                    <button key={e.val} className={`profile-option ${moodEnergy===e.val?'profile-option-active':''}`}
                      onClick={()=>setMoodEnergy(e.val)}>{e.label}</button>
                  ))}
                </div>
              </div>
              <div className="profile-field-full" style={{marginTop:'8px'}}><label>Stress Level</label>
                <div className="profile-options">
                  {[{val:'low',label:'😌 Low'},{val:'moderate',label:'😤 Moderate'},{val:'high',label:'😰 High'},{val:'very_high',label:'🤯 Very High'}].map(s=>(
                    <button key={s.val} className={`profile-option ${moodStress===s.val?'profile-option-active':''}`}
                      onClick={()=>setMoodStress(s.val)}>{s.label}</button>
                  ))}
                </div>
              </div>
              <div className="profile-field-full" style={{marginTop:'8px'}}><label>Notes (optional)</label>
                <input className="search-input" placeholder="What's on your mind?"
                  value={moodNotes} onChange={e=>setMoodNotes(e.target.value)}/></div>
              {moodMsg && <div className="log-message">{moodMsg}</div>}
              <button className="profile-save-btn" onClick={logMood}>Log Mood</button>
            </div>
            {moodLogs.length > 0 && (
              <div className="progress-card">
                <h3>📈 Mood History</h3>
                <div className="stat-tile-row">
                  <div className="stat-tile stat-tile-purple">
                    <div className="stat-tile-val">{(moodLogs.slice(0,7).reduce((s,m)=>s+m.moodScore,0)/Math.min(moodLogs.length,7)).toFixed(1)}</div>
                    <div className="stat-tile-label">Avg Mood</div>
                  </div>
                  <div className="stat-tile stat-tile-green">
                    <div className="stat-tile-val" style={{fontSize:'28px'}}>{['','😭','😢','😟','😕','😐','🙂','😊','😄','🤩','🥳'][moodLogs[0]?.moodScore||5]}</div>
                    <div className="stat-tile-label">Latest</div>
                  </div>
                  <div className="stat-tile stat-tile-orange">
                    <div className="stat-tile-val">{moodLogs.length}</div>
                    <div className="stat-tile-label">Days Logged</div>
                  </div>
                </div>
                <div className="weight-list">
                  {moodLogs.slice(0,10).map(m => (
                    <div key={m.id} className="weight-item">
                      <div>
                        <div style={{display:'flex',alignItems:'center',gap:'8px'}}>
                          <span style={{fontSize:'20px'}}>{['','😭','😢','😟','😕','😐','🙂','😊','😄','🤩','🥳'][m.moodScore]}</span>
                          <span style={{fontSize:'13px',fontWeight:'600'}}>{m.moodLabel} ({m.moodScore}/10)</span>
                        </div>
                        <div className="tab-micro-label">
                          {shortDate(m.date)} · Energy: {m.energyLevel} · Stress: {m.stressLevel}
                        </div>
                        {m.notes && <div className="tab-micro-label" style={{fontStyle:'italic'}}>"{m.notes}"</div>}
                      </div>
                      <button onClick={()=>deleteMood(m.id)} className="delete-btn">🗑️</button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* SUPPLEMENT TRACKER */}
        {activeTab === 'supplements' && (
          <div className="tab-content">
            <div className="log-card">
              <h3 className="log-title">💊 Supplement Tracker</h3>
              <p className="log-sub">Track your vitamins, minerals and supplements</p>
              <div className="profile-grid">
                <div className="profile-field" style={{gridColumn:'1/-1'}}><label>Supplement Name *</label>
                  <input className="profile-input" placeholder="e.g. Vitamin D, Creatine, Whey Protein..."
                    value={suppName} onChange={e=>setSuppName(e.target.value)}/></div>
                <div className="profile-field"><label>Dosage</label>
                  <input type="number" className="profile-input" placeholder="e.g. 500"
                    value={suppDosage} onChange={e=>setSuppDosage(e.target.value)}/></div>
                <div className="profile-field"><label>Unit</label>
                  <select className="profile-input" aria-label="Unit" value={suppUnit} onChange={e=>setSuppUnit(e.target.value)}>
                    {['mg','g','mcg','IU','ml','oz','serving','capsule','tablet','scoop'].map(u=>(
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="profile-field-full" style={{marginTop:'8px'}}><label>Time of Day</label>
                <div className="profile-options">
                  {[{val:'morning',label:'🌅 Morning'},{val:'pre_workout',label:'🏋️ Pre-Workout'},{val:'post_workout',label:'💪 Post-Workout'},{val:'evening',label:'🌙 Evening'},{val:'with_meal',label:'🍽️ With Meal'}].map(t=>(
                    <button key={t.val} className={`profile-option ${suppTime===t.val?'profile-option-active':''}`}
                      onClick={()=>setSuppTime(t.val)}>{t.label}</button>
                  ))}
                </div>
              </div>
              {suppMsg && <div className="log-message">{suppMsg}</div>}
              <button className="profile-save-btn" onClick={logSupplement}>Log Supplement</button>
            </div>
            {supplementLogs.length > 0 && (
              <div className="progress-card">
                <h3>💊 Today's Supplements</h3>
                <p className="tab-sub-label">
                  {supplementLogs.filter(s=>s.date===toLocalISO()).length} taken today
                </p>
                <div className="weight-list">
                  {supplementLogs.slice(0,20).map(s => (
                    <div key={s.id} className="weight-item">
                      <div>
                        <div style={{fontSize:'13px',fontWeight:'600'}}>{s.supplementName}</div>
                        <div className="tab-micro-label">
                          {s.dosage}{s.unit} · {s.timeOfDay?.replace('_',' ')} · {shortDate(s.date)}
                        </div>
                      </div>
                      <div style={{display:'flex',alignItems:'center',gap:'10px'}}>
                        <span className="supp-logged-pill">
                          ✓ Logged
                        </span>
                        <button onClick={()=>deleteSupplement(s.id)}
                          className="delete-btn">🗑️</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {supplementLogs.length === 0 && (
              <div className="progress-card">
                <div className="empty-state"><span>💊</span><p>No supplements logged yet</p></div>
              </div>
            )}
          </div>
        )}

      </main>

      <div className="bottomnav">
        {[
          {id:'dashboard',icon:'🏠',label:'Home'},
          {id:'log',icon:'🍽️',label:'Food'},
          {id:'exercise',icon:'💪',label:'Activity'},
          {id:'progress',icon:'📊',label:'Progress'},
          {id:'achievements',icon:'🏆',label:'Awards'},
          {id:'bodyfat',icon:'📏',label:'Body Fat'},
          {id:'coach',icon:'🤖',label:'Coach'},
          {id:'sleep',icon:'😴',label:'Sleep'},
          {id:'mood',icon:'😊',label:'Mood'},
          {id:'supplements',icon:'💊',label:'Supplements'},
          ...(isAdmin ? [{id:'admin',icon:'🛠️',label:'Admin'}] : []),
        ].map(item=>(
          <button key={item.id} className={`bottomnav-btn ${activeTab===item.id?'bottomnav-active':''}`}
            onClick={()=>{ setActiveTab(item.id); if (item.id === 'admin') fetchAdminStats(true); }}>
            <span>{item.icon}</span>
            <span>{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map(char => char.charCodeAt(0)));
}
export { AdminDashboard, fmtBytes, fmtUptime };
export default App;