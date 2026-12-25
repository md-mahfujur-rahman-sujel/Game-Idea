// One versioned save document with a previous-good slot and daily recovery copy.
// IndexedDB is primary; localStorage is the fallback and keeps a separate daily copy.

export const SAVE_VERSION = 5;
const DB_NAME = 'little-batch-works';
const STORE = 'saves';
const KEY = 'current';
const BACKUP = 'backup';
const DAILY = 'daily';
const LS_KEYS = {
  [KEY]: 'lbw.save.v1',
  [BACKUP]: 'lbw.save.backup.v1',
  [DAILY]: 'lbw.save.daily.v1',
};
const DAY_MS = 24 * 60 * 60 * 1000;
const PRIORITY = { [KEY]: 3, [BACKUP]: 2, [DAILY]: 1 };
const STORAGE_PRIORITY = { native: 3, idb: 2, local: 1 };

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no-idb'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('idb-open-failed'));
  });
}

function idbGet(db, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbSet(db, key, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('idb-write-aborted'));
  });
}

function idbDel(db, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export class SaveStore {
  constructor() {
    this.db = null;
    this.mode = 'idb';
    this.lastError = null;
    this.native = null;
    this.nativeChecked = false;
  }

  async nativeSave() {
    if (this.nativeChecked) return this.native;
    this.nativeChecked = true;
    if (typeof window === 'undefined') return null;
    if (window.lbwDesktopSave) {
      this.native = window.lbwDesktopSave;
      return this.native;
    }
    if (window.Capacitor?.isNativePlatform?.()) {
      try {
        const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
        this.native = {
          read: async () => (await Filesystem.readFile({ path: 'little-batch-works-save.json', directory: Directory.Data, encoding: Encoding.UTF8 })).data,
          write: async value => Filesystem.writeFile({ path: 'little-batch-works-save.json', directory: Directory.Data, encoding: Encoding.UTF8, data: value }),
          clear: async () => Filesystem.deleteFile({ path: 'little-batch-works-save.json', directory: Directory.Data }),
        };
      } catch (err) {
        this.lastError = String(err && err.message || err);
      }
    }
    return this.native;
  }

  async init() {
    try {
      this.db = await openDB();
      this.mode = 'idb';
    } catch (err) {
      this.db = null;
      this.mode = 'local';
      this.lastError = String(err && err.message || err);
    }
  }

  async _copies(key) {
    const copies = [];
    if (this.db) {
      try {
        const value = await idbGet(this.db, key);
        if (value !== undefined) copies.push({ key, storage: 'idb', value });
      } catch (err) {
        this.lastError = String(err && err.message || err);
      }
    }
    try {
      const raw = localStorage.getItem(LS_KEYS[key]);
      if (raw) {
        try { copies.push({ key, storage: 'local', value: JSON.parse(raw) }); }
        catch { copies.push({ key, storage: 'local', raw, parseError: true }); }
      }
    } catch (err) {
      this.lastError = String(err && err.message || err);
    }
    if (key === KEY) {
      const native = await this.nativeSave();
      if (native) {
        try {
          const raw = await native.read();
          if (raw) {
            try { copies.push({ key, storage: 'native', value: typeof raw === 'string' ? JSON.parse(raw) : raw }); }
            catch { copies.push({ key, storage: 'native', raw, parseError: true }); }
          }
        } catch (err) {
          // A missing mirror is normal on first launch; report other read failures.
          if (!/not.?found|does not exist|no such file/i.test(String(err && err.message || err))) {
            this.lastError = String(err && err.message || err);
          }
        }
      }
    }
    return copies;
  }

  async _write(key, value, mirror = false) {
    let stored = false;
    if (this.db) {
      try { await idbSet(this.db, key, value); stored = true; }
      catch (err) { this.lastError = String(err && err.message || err); }
    }
    if (!stored || mirror) {
      try {
        localStorage.setItem(LS_KEYS[key], JSON.stringify(value));
        stored = true;
      } catch (err) {
        this.lastError = String(err && err.message || err);
      }
    }
    if (!stored) throw new Error(this.lastError || 'save-storage-unavailable');
    if (key === KEY) {
      const native = await this.nativeSave();
      if (native) {
        try { await native.write(JSON.stringify(value)); }
        catch (err) { this.lastError = String(err && err.message || err); }
      }
    }
    return true;
  }

  async save(doc) {
    const currentCopies = await this._copies(KEY);
    const previous = currentCopies
      .filter(copy => validateDoc(copy.value))
      .sort((a, b) => b.value.updatedAt - a.value.updatedAt)[0];
    if (previous && previous.value.updatedAt < doc.updatedAt) {
      try { await this._write(BACKUP, previous.value, true); }
      catch { /* Keep the current save even if the backup medium is full. */ }
    }

    await this._write(KEY, doc);

    const dailyCopies = await this._copies(DAILY);
    const daily = dailyCopies
      .filter(copy => validateDoc(copy.value))
      .sort((a, b) => b.value.updatedAt - a.value.updatedAt)[0];
    if (!daily || doc.updatedAt - daily.value.updatedAt >= DAY_MS) {
      try { await this._write(DAILY, doc, true); }
      catch { /* Current and previous-good saves remain usable. */ }
    }
    return true;
  }

  // The page can disappear before an IndexedDB write commits. localStorage is
  // synchronous, so this copy is safe to write while the page is closing.
  saveSync(doc) {
    try {
      localStorage.setItem(LS_KEYS[KEY], JSON.stringify(doc));
      return true;
    } catch (err) {
      this.lastError = String(err && err.message || err);
      return false;
    }
  }

  async load() {
    const copies = [];
    for (const key of [KEY, BACKUP, DAILY]) copies.push(...await this._copies(key));
    const candidates = copies
      .filter(copy => validateDoc(copy.value))
      .sort((a, b) => (b.value.updatedAt - a.value.updatedAt)
        || (PRIORITY[b.key] - PRIORITY[a.key])
        || (STORAGE_PRIORITY[b.storage] - STORAGE_PRIORITY[a.storage]));
    if (candidates.length) {
      const best = candidates[0];
      // The exit save writes only the synchronous copy, so a newer local copy beside a
      // healthy database is a normal start, not a recovery.
      const databaseOk = candidates.some(copy => copy.key === KEY && copy.storage === 'idb');
      const status = best.key === KEY
        ? databaseOk ? 'ok' : 'mirror'
        : best.key;
      return { status, doc: repairDoc(migrate(best.value)), restoredFrom: best.key, storage: best.storage };
    }
    if (copies.length) {
      return {
        status: 'corrupt',
        damaged: copies.map(copy => ({ key: copy.key, storage: copy.storage, value: copy.value, raw: copy.raw, parseError: !!copy.parseError })),
      };
    }
    return { status: 'empty' };
  }

  downloadDamaged(copies = []) {
    if (!copies.length) return false;
    return this._download(`little-batch-works-damaged-save-${Date.now()}.json`, { exportedAt: new Date().toISOString(), damagedSaves: copies });
  }

  downloadDoc(doc) {
    return this._download(`little-batch-works-save-${new Date().toISOString().slice(0, 10)}.json`, doc);
  }

  _download(name, value) {
    if (typeof document === 'undefined' || typeof Blob === 'undefined') return false;
    const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  }

  async clear() {
    if (this.db) {
      await Promise.allSettled([KEY, BACKUP, DAILY].map(key => idbDel(this.db, key)));
    }
    try {
      for (const key of Object.values(LS_KEYS)) localStorage.removeItem(key);
    } catch { /* Ignore unavailable local storage. */ }
    const native = await this.nativeSave();
    if (native) {
      try { await native.clear(); }
      catch (err) {
        if (!/not.?found|does not exist|no such file/i.test(String(err && err.message || err))) {
          this.lastError = String(err && err.message || err);
        }
      }
    }
  }
}

export function validateDoc(doc) {
  if (!doc || typeof doc !== 'object') return false;
  if (typeof doc.version !== 'number' || doc.version < 1 || doc.version > SAVE_VERSION) return false;
  if (!doc.profile || typeof doc.profile !== 'object') return false;
  if (!Array.isArray(doc.profile.unlocked) || !doc.profile.unlocked.every(id => typeof id === 'string')) return false;
  if (doc.updatedAt != null && (!Number.isFinite(doc.updatedAt) || doc.updatedAt < 0)) return false;
  if (doc.level != null) {
    if (typeof doc.level !== 'object' || typeof doc.level.levelId !== 'string') return false;
    if (!doc.level.state || typeof doc.level.state !== 'object') return false;
  }
  return true;
}

// Reads an exported save file. Returns null when the text is not a usable save.
export function parseSaveFile(text) {
  let doc;
  try { doc = JSON.parse(text); }
  catch { return null; }
  if (!validateDoc(doc)) return null;
  return repairDoc(migrate(doc));
}

// Fills in the optional profile parts the game reads without checking, so one
// missing or mistyped field never turns a readable save into a crash.
export function repairDoc(doc) {
  const profile = doc.profile;
  const completed = profile.completed;
  profile.completed = completed && typeof completed === 'object' && !Array.isArray(completed) ? completed : {};
  for (const [id, record] of Object.entries(profile.completed)) {
    if (!record || typeof record !== 'object') { delete profile.completed[id]; continue; }
    record.optional = Array.isArray(record.optional) ? record.optional.filter(x => typeof x === 'string') : [];
  }
  const raw = profile.settings && typeof profile.settings === 'object' ? profile.settings : {};
  const settings = {};
  for (const [key, fallback] of Object.entries(DEFAULT_SETTINGS)) {
    const value = raw[key];
    if (typeof fallback === 'number') settings[key] = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
    else settings[key] = typeof value === 'boolean' ? value : fallback;
  }
  profile.settings = settings;
  if (!profile.unlocked.includes('tutorial')) profile.unlocked.unshift('tutorial');
  if (!Number.isFinite(doc.updatedAt)) doc.updatedAt = 0;
  return doc;
}

// One entry per version bump: MIGRATIONS[n] upgrades a version-n document to n + 1.
// Add the step here, then raise SAVE_VERSION. Older saves are upgraded in order on load,
// so a bump never makes an existing save unreadable.
function addOrderBonusDefaults(state) {
  if (!state || typeof state !== 'object') return state;
  return {
    ...state,
    orders: {
      ...(state.orders || {}),
      active: (state.orders?.active || []).map(order => ({
        ...order,
        bonusTiers: Array.isArray(order.bonusTiers) ? order.bonusTiers : [],
      })),
    },
  };
}

function addRoutingDeviceDefaults(state) {
  if (!state || typeof state !== 'object') return state;
  return {
    ...state,
    objects: (state.objects || []).map(object => {
      if (object.type === 'splitter') {
        return {
          ...object,
          routerTimer: Number.isFinite(object.routerTimer) ? object.routerTimer : 0,
          nextExit: Number.isFinite(object.nextExit) ? object.nextExit : 0,
          output: (object.output || []).map(item => ({ ...item, route: Number.isFinite(item.route) ? item.route : 0 })),
        };
      }
      if (object.type === 'merger') {
        return {
          ...object,
          routerTimer: Number.isFinite(object.routerTimer) ? object.routerTimer : 0,
          routerIndex: Number.isFinite(object.routerIndex) ? object.routerIndex : 0,
        };
      }
      return object;
    }),
  };
}

function addRushHourDefaults(state) {
  if (!state || typeof state !== 'object') return state;
  const orders = state.orders || {};
  return {
    ...state,
    orders: {
      ...orders,
      rushTicks: Number.isFinite(orders.rushTicks) ? Math.max(0, Math.min(900, Math.floor(orders.rushTicks))) : 0,
      rushCooldownTicks: Number.isFinite(orders.rushCooldownTicks) ? Math.max(0, Math.min(3000, Math.floor(orders.rushCooldownTicks))) : 0,
    },
  };
}

const MIGRATIONS = {
  1: doc => ({
    ...doc,
    profile: {
      ...doc.profile,
      townState: doc.profile.townState
        || (doc.level?.levelId === 'town' ? addOrderBonusDefaults(doc.level.state) : null),
    },
    level: doc.level ? { ...doc.level, state: addOrderBonusDefaults(doc.level.state) } : null,
  }),
  2: doc => ({
    ...doc,
    profile: {
      ...doc.profile,
      townState: addOrderBonusDefaults(doc.profile.townState),
      weekly: doc.profile.weekly || null,
    },
    level: doc.level ? { ...doc.level, state: addOrderBonusDefaults(doc.level.state) } : null,
  }),
  3: doc => {
    const profile = { ...doc.profile };
    if (profile.stats && typeof profile.stats === 'object') {
      profile.stats = { ...profile.stats, tartOrders: profile.stats.tartOrders || 0 };
    }
    profile.townState = addRoutingDeviceDefaults(profile.townState);
    return {
      ...doc,
      profile,
      level: doc.level ? { ...doc.level, state: addRoutingDeviceDefaults(doc.level.state) } : null,
    };
  },
  4: doc => {
    const profile = { ...doc.profile, townState: addRushHourDefaults(doc.profile.townState) };
    return {
      ...doc,
      profile,
      level: doc.level ? { ...doc.level, state: addRushHourDefaults(doc.level.state) } : null,
    };
  },
};

export function migrate(doc) {
  let out = doc;
  while (out.version < SAVE_VERSION) {
    const step = MIGRATIONS[out.version];
    if (!step) break;
    out = { ...step(out), version: out.version + 1 };
  }
  return out;
}

export const DEFAULT_SETTINGS = {
  music: 0.5,
  sfx: 0.7,
  muted: false,
  reducedMotion: false,
  gridOverlay: false,
  statusOverlay: true,
  hints: true,
  overnight: true,
};

export function freshDoc() {
  return {
    version: SAVE_VERSION,
    updatedAt: Date.now(),
    profile: {
      unlocked: ['tutorial'],
      completed: {},
      settings: { ...DEFAULT_SETTINGS },
      townState: null,
      weekly: null,
      recipes: {},
      createdAt: Date.now(),
    },
    level: null,
  };
}
