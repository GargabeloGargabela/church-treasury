'use strict';

/* Constants and global runtime flags. All settings come from src/config/firebase-config.js */

const AppConfig = window.ChurchApp.Config;
const AppStore = window.ChurchApp.Store;
const AppPerm = window.ChurchApp.Permissions;

const OWNER_EMAIL = AppConfig.OWNER_EMAIL;
const FIREBASE_CONFIG = AppConfig.FIREBASE_CONFIG;
const STORAGE_KEY = AppConfig.STORAGE_KEY;
const MONTHS_AR = AppConfig.MONTHS_AR;
const DONATION_CATEGORIES = AppConfig.DONATION_CATEGORIES;
const EXPENSE_CATEGORIES = AppConfig.EXPENSE_CATEGORIES;

let useFirebase = Boolean(FIREBASE_CONFIG.apiKey && typeof firebase !== 'undefined');
let db = null, auth = null;
let currentUser = { email: OWNER_EMAIL, displayName: 'المالك (وضع محلي)' };
let currentUserDoc = null; // Non-owner user's own permission doc from Firestore
let cashflowChart = null, expensesChart = null, confirmCallback = null;
let activeUnsubscribers = [];
