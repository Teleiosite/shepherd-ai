
import React, { useState, useEffect, useRef as _useRef } from 'react';
import { BrowserRouter, Routes, Route, Link, useLocation, useNavigate, Navigate } from 'react-router-dom';
import {
  LayoutDashboard, Users, BookOpen, Send, Menu, Settings as SettingsIcon,
  MessageCircle, Zap, Loader2, LogOut, Calendar, Bot, Package, Globe,
  CreditCard, Lock, Sparkles, ArrowRight, X, Shield
} from 'lucide-react';
import { BACKEND_URL } from './services/env';

export type PlanTier = 'starter' | 'growth' | 'enterprise';

export const PLAN_LEVELS: Record<PlanTier, number> = {
  starter: 1,
  growth: 2,
  enterprise: 3
};

export const PLAN_DETAILS: Record<PlanTier, { name: string; price: string }> = {
  starter: { name: 'Starter Concierge', price: '₦100,000/mo' },
  growth: { name: 'Growth & Omnichannel', price: '₦250,000/mo' },
  enterprise: { name: 'Enterprise & Marketplace', price: '₦500,000/mo' }
};
import SuperAdminDashboard from './components/SuperAdminDashboard';
import Dashboard from './components/Dashboard';
import ContactsManager from './components/ContactsManager';
import KnowledgeBase from './components/KnowledgeBase-enhanced';
import CampaignScheduler from './components/CampaignScheduler';
import LiveChats from './components/LiveChats';
import Settings from './components/Settings';
import Auth from './components/Auth';
import LandingPage from './components/LandingPage';
import WorkflowsManager from './components/WorkflowsManager';
import Groups from './pages/Groups';
import CatalogManager from './components/CatalogManager';
import WidgetConfigurator from './components/WidgetConfigurator';
import SubscriptionBilling from './components/SubscriptionBilling';
import { Contact, KnowledgeResource, MessageLog, ContactCategory, MessageStatus, DEFAULT_CATEGORIES, WorkflowStep, User, AgentSuggestion, MediaFile } from './types';
import { v4 as uuidv4 } from 'uuid';
import { generateMessage } from './services/geminiService';
import { getRecommendedWorkflowStep } from './utils/workflows';
import { whatsappService } from './services/whatsappService';
import { authService } from './services/authService';
import { storage } from './services/storage';
import { generateAgentReply, getAgentSettings } from './services/aiAgentService';
import { getMediaFiles } from './services/mediaLibraryService';
import { createBooking, formatConfirmationMessage } from './services/bookingService';
import MediaLibrary from './components/MediaLibrary';
import Bookings from './pages/Bookings';


// Mock Data for Initial Load
const initialContacts: Contact[] = [
  { id: '1', name: 'John Okeke', phone: '+2348012345678', category: ContactCategory.NEW_CONVERT, joinDate: new Date().toISOString(), notes: 'Accepted Christ on Sunday', status: 'Active' },
  { id: '2', name: 'Sarah Williams', phone: '+2348087654321', category: ContactCategory.FIRST_TIMER, joinDate: new Date(Date.now() - 86400000).toISOString(), notes: 'Invited by Grace', status: 'Active' },
  { id: '3', name: 'Pastor Mike', phone: '+2348099887766', category: ContactCategory.BORN_AGAIN, joinDate: new Date(Date.now() - 100000000).toISOString(), notes: 'Leader', status: 'Active' },
];

const newConvertPlanContent = `30-Day New Convert Discipleship Plan

Operation Win Bu Spiritual Growth Track

Target Audience: Individuals who recently gave their life to Christ (Altar Call or Evangelism).
Goal: Establish salvation assurance, build spiritual habits, and integrate into the workforce.

Week 1: Foundation (Assurance of Salvation)

Goal: Ensure they know they are saved and start talking to God.

Day 0 (Immediate - Within 2 hours)
Method: SMS / WhatsApp Text
"Welcome to the family, [Name]! The angels are rejoicing over you today, and so are we! Remember 2 Corinthians 5:17 - 'If anyone is in Christ, he is a new creation.' Your past is gone; a new life has begun. Rest well tonight! - Pastor [Your Name]"

Day 1 (Morning)
Method: Personal Voice Note
"Good morning [Name]. I am so proud of the decision you made. I want to assure you that this is not about feelings; it is about God’s promise. Jesus said, 'Him that comes to me I will in no wise cast out.' You are safe in His hands. Have a blessed day!"

Day 3 (Wednesday)
Method: The "Oxygen" Check (Prayer & Word)
"Hi [Name]. Just checking in! In this new walk, Prayer is your breath and the Bible is your food.

Read: John 1:1-5 today.

Pray: Just talk to God like a Father.
Let me know if you have a Bible, or we can help you get one!"

Day 6 (Saturday)
Method: Service Reminder
"Happy Weekend [Name]! Can’t wait to see you at your first service as a new believer tomorrow! 6pm at BBS Class (C102/C201). Come expecting God to speak to you. See you there!"

Week 2: Identity (Who You Are Now)

Goal: Overcoming doubt and understanding the Holy Spirit.

Day 8 (Monday) "Happy Monday [Name]! Trust you had a blessed weekend. It is Pastor [Your Name] here. I wanted to check in were you able to make it to fellowship yesterday? We are praying for you either way, and if the enemy tried to whisper doubts to you? Remind him of Romans 8:1 - 'There is no condemnation for those in Christ Jesus.' You are forgiven!"

Day 10 (Wednesday)
Method: Evangelism Invitation (Observation)
"Hello [Name]. One way we grow is by seeing others share their faith. We are going out for Evangelism tomorrow (Thursday) at 6:30pm at BBS Car Park. You don’t have to preach—just come and watch the family in action! Would you like to join?"

Day 13 (Saturday)
Method: Resource (Intimacy with God)
"Hi [Name]. As you grow, you need power, and that power comes from relationship.
I want you to watch this powerful message by Apostle Joshua Selman on Keys to Intimacy with God.

Watch here: https://www.youtube.com/watch?v=cNA5lJ-3Qbw

The Holy Spirit is your Helper. Read Acts 1:8 this weekend too. Praying for you!"

Week 3: Purpose & Lifestyle

Goal: Separation from the world and finding purpose.

Day 15 (Monday)
"Happy new week [Name]! As a believer, we are in the world but not of it. This week, ask God: 'What habits do I need to change to please You?' I’m here if you have questions about challenges you are facing."

Day 18 (Thursday)
Method: The "Purpose" Video
"Hi [Name]. Many people ask, 'Why am I here?' I want you to watch this short clip by Apostle Joshua Selman on Finding Purpose. It will bless you massive.

Watch here: https://www.youtube.com/shorts/8HFpQ0M7tqs

Let me know what you think!"

Day 20 (Saturday)
Method: Baptism Check
"Hi [Name]. In the Bible, after people believed, they were baptized. It is an outward sign of your inner change. Are you ready to take that step? We have a baptism coming up soon!"

Week 4: Integration (From Convert to Disciple)

Goal: Joining the workforce and taking responsibility.

Day 24 (Wednesday)
Method: Discipleship Invite
"Hello [Name]. You have been growing so fast! We have a Believers' Class/Discipleship group where we go deeper into the Word. I think you are ready for it. Can I send you the details?"

Day 28 (Sunday Night)
"30 Days! [Name], can you believe it has been a month since you gave your life to Christ? Look at how you are growing. I am so proud of you. This is just the beginning."

Day 30 (Tuesday)
Method: The "Next Level" Call
"Hi [Name]. Now that you are established, it’s time to serve. God gave you gifts to build His kingdom. Let’s chat this Sunday about where you can fit into the Operation Win Bu workforce. The harvest is plenty!"

AI Triggers (Special Cases)

If they text: "I sinned / I messed up"

Response: "Don't run from God, run to Him. 1 John 1:9 says if we confess, He is faithful to forgive. This is a stumble, not a fall. Get back up, [Name]. God loves you."

If they text: "I feel attacked / Bad dreams"

Response: "We have authority in Jesus' name. Read Psalm 91 before you sleep tonight. I am praying agreement with you right now for peace. You are covered by the Blood."

If they stop responding:

Action: Switch to "Re-engagement/Care" mode (gentle check-ins once a week).
`;

const initialResources: KnowledgeResource[] = [
  { id: '101', title: 'New Believers Manual - Chapter 1', type: 'Book', content: 'Welcome to the family of God! Salvation is a free gift...', uploadDate: new Date().toISOString() },
  { id: '102', title: 'Sermon: Faith that Moves Mountains', type: 'Sermon', content: 'Faith is not just believing, it is acting on the Word of God...', uploadDate: new Date().toISOString() },
  { id: '103', title: '30-Day New Convert Follow-Up Plan', type: 'Book', content: newConvertPlanContent, uploadDate: new Date().toISOString() },
];

// Mobile Bottom Navigation Component
const MobileBottomNav = () => {
  const location = useLocation();
  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-gray-200 h-16 flex items-center justify-around px-4 shadow-lg">
      <Link to="/" className={`flex flex-col items-center justify-center w-16 h-12 rounded-lg transition-all`}>
        <LayoutDashboard size={20} className={location.pathname === '/' ? 'text-teal-500' : 'text-gray-500'} />
        <span className={`text-[10px] mt-0.5 font-medium ${location.pathname === '/' ? 'text-teal-500' : 'text-gray-600'}`}>Dashboard</span>
      </Link>
      <Link to="/contacts" className={`flex flex-col items-center justify-center w-16 h-12 rounded-lg transition-all`}>
        <Users size={20} className={location.pathname === '/contacts' ? 'text-teal-500' : 'text-gray-500'} />
        <span className={`text-[10px] mt-0.5 font-medium ${location.pathname === '/contacts' ? 'text-teal-500' : 'text-gray-600'}`}>Contacts</span>
      </Link>
      <Link to="/campaigns" className={`flex flex-col items-center justify-center w-16 h-12 rounded-lg transition-all`}>
        <Send size={20} className={location.pathname === '/campaigns' ? 'text-teal-500' : 'text-gray-500'} />
        <span className={`text-[10px] mt-0.5 font-medium ${location.pathname === '/campaigns' ? 'text-teal-500' : 'text-gray-600'}`}>Send</span>
      </Link>
      <Link to="/chats" className={`flex flex-col items-center justify-center w-16 h-12 rounded-lg transition-all`}>
        <MessageCircle size={20} className={location.pathname === '/chats' ? 'text-teal-500' : 'text-gray-500'} />
        <span className={`text-[10px] mt-0.5 font-medium ${location.pathname === '/chats' ? 'text-teal-500' : 'text-gray-600'}`}>Chats</span>
      </Link>
      <Link to="/settings" className={`flex flex-col items-center justify-center w-16 h-12 rounded-lg transition-all`}>
        <SettingsIcon size={20} className={location.pathname === '/settings' ? 'text-teal-500' : 'text-gray-500'} />
        <span className={`text-[10px] mt-0.5 font-medium ${location.pathname === '/settings' ? 'text-teal-500' : 'text-gray-600'}`}>Settings</span>
      </Link>
    </nav>
  );
};

function App() {
  // Authentication State
  const [user, setUser] = useState<User | null>(authService.getCurrentUserSync());
  const [authChecked, setAuthChecked] = useState(false);
  const [authModalView, setAuthModalView] = useState<'login' | 'register' | null>(() => {
    if (typeof window !== 'undefined') {
      const fullPath = (window.location.pathname + window.location.hash).toLowerCase();
      if (fullPath.includes('login') || fullPath.includes('signin')) return 'login';
      if (fullPath.includes('register') || fullPath.includes('signup')) return 'register';
    }
    return null;
  });

  // Automatically migrate legacy hash URLs (e.g. /#/admin) to clean paths (/admin)
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#/')) {
      const cleanPath = window.location.hash.slice(1);
      window.history.replaceState(null, '', cleanPath);
    }
  }, []);

  // Check authentication on mount
  useEffect(() => {
    const checkAuth = async () => {
      const isAuth = authService.isAuthenticated();
      if (isAuth) {
        // Have token, fetch user data
        const userData = await authService.getCurrentUser();
        setUser(userData);
        if (userData?.organizationName) {
          const storedOrg = localStorage.getItem('shepherd_org_name');
          if (!storedOrg || storedOrg === 'My Local Church' || storedOrg === 'My Organization') {
            setOrganizationName(userData.organizationName);
            localStorage.setItem('shepherd_org_name', userData.organizationName);
          }
        }
      } else {
        // No token, clear any old data
        setUser(null);
      }
      setAuthChecked(true);
    };
    checkAuth();
  }, []);

  // Organization Plan State & Locked Feature Modal
  const [userPlan, setUserPlan] = useState<PlanTier>('starter');
  const [customPermissions, setCustomPermissions] = useState<Record<string, boolean>>({});
  const [lockedFeatureModal, setLockedFeatureModal] = useState<{
    isOpen: boolean;
    featureName: string;
    requiredPlan: 'growth' | 'enterprise';
    description: string;
  } | null>(null);

  useEffect(() => {
    const fetchUserPlan = async () => {
      try {
        const token = localStorage.getItem('authToken');
        if (token) {
          const res = await fetch(`${BACKEND_URL}/api/settings/ai-config`, {
            headers: { 'Authorization': `Bearer ${token}` }
          });
          if (res.ok) {
            const data = await res.json();
            if (data.subscription_plan) {
              const p = data.subscription_plan.toLowerCase() as PlanTier;
              if (['starter', 'growth', 'enterprise'].includes(p)) {
                setUserPlan(p);
              }
            }
            if (data.custom_permissions && typeof data.custom_permissions === 'object') {
              setCustomPermissions(data.custom_permissions);
            }
          }
        }
      } catch (err) {
        console.error('Failed to load organization plan:', err);
      }
    };

    if (user) {
      fetchUserPlan();
    }
  }, [user]);

  // Check if a specific feature is allowed: customPermissions overrides base plan
  const isFeatureAllowed = (featureId?: string, requiredPlan?: PlanTier): boolean => {
    if (featureId && customPermissions && typeof customPermissions[featureId] === 'boolean') {
      return customPermissions[featureId];
    }
    if (!requiredPlan) return true;
    return PLAN_LEVELS[userPlan] >= PLAN_LEVELS[requiredPlan];
  };


  // Check if current user is super admin
  const isSuperAdmin = Boolean(
    user?.email && ['seye@gmail.com', 'seye4kunmi@gmail.com'].includes(user.email.toLowerCase().trim())
  );

  // Data State - Initialize as empty and load from backend
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [contactsLoaded, setContactsLoaded] = useState(false);

  const [resources, setResources] = useState<KnowledgeResource[]>(() => {
    try {
      const saved = localStorage.getItem('shepherd_resources');
      return saved ? JSON.parse(saved) : initialResources;
    } catch (e) {
      console.error("Failed to parse resources", e);
      return initialResources;
    }
  });

  const [logs, setLogs] = useState<MessageLog[]>(() => {
    try {
      const saved = localStorage.getItem('shepherd_logs');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      console.error("Failed to parse logs", e);
      return [];
    }
  });

  const [aiName, setAiName] = useState<string>(() => {
    return localStorage.getItem('shepherd_ai_name') || "Shepherd AI";
  });

  const [organizationName, setOrganizationName] = useState<string>(() => {
    return localStorage.getItem('shepherd_org_name') || "My Local Church";
  });

  const [categories, setCategories] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('shepherd_categories');
      return saved ? JSON.parse(saved) : DEFAULT_CATEGORIES;
    } catch (e) {
      return DEFAULT_CATEGORIES;
    }
  });

  // Business type (generic — works for any industry)
  const [businessType, setBusinessType] = useState<string>(() => {
    return localStorage.getItem('shepherd_business_type') || 'Organization';
  });

  // AI Agent state
  const [suggestedReplies, setSuggestedReplies] = useState<Record<string, AgentSuggestion>>({});
  const [mediaFiles, setMediaFiles] = useState<MediaFile[]>(getMediaFiles);

  const [autoRunEnabled, setAutoRunEnabled] = useState<boolean>(() => {
    return localStorage.getItem('shepherd_autorun_enabled') === 'true';
  });

  const [isSidebarOpen, setSidebarOpen] = useState(() => {
    // Start closed on mobile, open on desktop
    return window.innerWidth >= 768;
  });
  const [autoRunProgress, setAutoRunProgress] = useState<{ current: number, total: number } | null>(null);

  // Load contacts from backend when user authenticates
  useEffect(() => {
    const loadContactsFromBackend = async () => {
      if (!user) {
        setContacts([]);
        setContactsLoaded(false);
        setLogs([]); // Clear logs on logout
        return;
      }

      try {
        console.log('📡 Loading contacts from backend...');
        const backendContacts = await storage.refreshContacts();
        setContacts(backendContacts);
        setContactsLoaded(true);
        console.log(`✅ Loaded ${backendContacts.length} contacts from backend`);
      } catch (error) {
        console.error('Failed to load contacts:', error);
        // Fallback to empty array on error
        setContacts([]);
        setContactsLoaded(true);
      }
    };

    loadContactsFromBackend();
  }, [user]);

  // Poll backend for new contacts and messages every 5 seconds when user is authenticated
  useEffect(() => {
    if (!user) return;

    const pollBackendData = async () => {
      try {
        // 1. Poll Contacts (preserve recently-added local WebSocket contacts until backend returns them)
        const backendContacts = await storage.refreshContacts();
        setContacts(prev => {
          const backendPhones = new Set(
            backendContacts.map(c => (c.phone || '').replace(/\D/g, '')).filter(p => p.length >= 7)
          );
          const backendWaIds = new Set(
            backendContacts.map(c => (c as any).whatsappId).filter(Boolean)
          );
          const nowMs = Date.now();
          const recentLocalOnly = prev.filter(c => {
            if (backendContacts.some(bc => bc.id === c.id)) return false;
            const cWaId = (c as any).whatsappId;
            if (cWaId && backendWaIds.has(cWaId)) return false;
            const cPhone = (c.phone || '').replace(/\D/g, '');
            if (cPhone.length >= 7 && backendPhones.has(cPhone)) return false;
            const joinedAt = new Date(c.joinDate || 0).getTime();
            return (nowMs - joinedAt) < 60000;
          });
          if (recentLocalOnly.length === 0 && backendContacts.length === prev.length && backendContacts.every((bc, i) => prev[i]?.id === bc.id)) {
            return prev;
          }
          return [...recentLocalOnly, ...backendContacts];
        });

        // 2. Poll Messages
        const backendLogs = await storage.refreshLogs();
        setLogs(prev => {
          // Track matched server logs to avoid duplicate additions/pairings
          const matchedServerLogIds = new Set<string>();

          // Reconcile and update existing local logs
          const updatedLogs = prev.map(localLog => {
            // 1. Exact ID match
            const exactMatch = backendLogs.find((l: MessageLog) => l.id === localLog.id);
            if (exactMatch) {
              matchedServerLogIds.add(exactMatch.id);
              if (exactMatch.status !== localLog.status) {
                return { ...localLog, status: exactMatch.status };
              }
              return localLog;
            }

            // 2. Content-based match for outbound messages (reconciles optimistic client UUID to server ID)
            if (localLog.type === 'Outbound') {
              const localTime = new Date(localLog.timestamp).getTime();
              const contentMatch = backendLogs.find((serverLog: MessageLog) => {
                if (serverLog.type !== 'Outbound') return false;
                if (matchedServerLogIds.has(serverLog.id)) return false;
                if (serverLog.contactId !== localLog.contactId) return false;
                if (serverLog.content !== localLog.content) return false;

                const serverTime = new Date(serverLog.timestamp).getTime();
                // Match if sent within 60 seconds of each other (handles clock drift and network lag)
                return Math.abs(localTime - serverTime) < 60000;
              });

              if (contentMatch) {
                matchedServerLogIds.add(contentMatch.id);
                console.log(`[Poller] Reconciled optimistic message ID: ${localLog.id} -> ${contentMatch.id}`);
                return {
                  ...localLog,
                  id: contentMatch.id,
                  status: contentMatch.status,
                  timestamp: contentMatch.timestamp
                };
              }
            }

            return localLog;
          });

          // Server logs that were not matched to any local log
          const newLogs = backendLogs.filter((l: MessageLog) => !matchedServerLogIds.has(l.id));

          if (newLogs.length === 0) {
            // Check if any log had its status or ID updated
            const hasChanged = updatedLogs.some((l, idx) => {
              const prevLog = prev[idx];
              return l.id !== prevLog.id || l.status !== prevLog.status;
            });

            if (!hasChanged) {
              if (prev.length === 0 && backendLogs.length > 0) {
                return backendLogs;
              }
              return prev;
            }
            return updatedLogs;
          }

          const merged = [...updatedLogs];
          newLogs.forEach((l: MessageLog) => {
            if (!merged.some(existing => existing.id === l.id)) {
              merged.push(l);
            }
          });
          return merged;
        });
      } catch (error) {
        console.error('Error polling backend data:', error);
      }
    };

    pollBackendData(); // Run immediately on mount/auth
    const interval = setInterval(pollBackendData, 5000); // Poll every 5 seconds
    return () => clearInterval(interval);
  }, [user]);

  // Persistence - REMOVED contacts localStorage (now using backend)
  // useEffect(() => localStorage.setItem('shepherd_contacts', JSON.stringify(contacts)), [contacts]);
  useEffect(() => localStorage.setItem('shepherd_resources', JSON.stringify(resources)), [resources]);
  useEffect(() => localStorage.setItem('shepherd_resources', JSON.stringify(resources)), [resources]);
  useEffect(() => localStorage.setItem('shepherd_logs', JSON.stringify(logs)), [logs]);
  useEffect(() => localStorage.setItem('shepherd_ai_name', aiName), [aiName]);
  useEffect(() => localStorage.setItem('shepherd_org_name', organizationName), [organizationName]);
  useEffect(() => localStorage.setItem('shepherd_categories', JSON.stringify(categories)), [categories]);

  // AUTOMATION ENGINE: Check for Smart Workflows
  useEffect(() => {
    if (!user) return; // Do not run automation if not logged in

    const runAutomation = async () => {
      const lastRunDate = localStorage.getItem('shepherd_last_autorun_date');
      const todayStr = new Date().toISOString().split('T')[0];

      // Only run if enabled AND not run today
      if (autoRunEnabled && lastRunDate !== todayStr && contacts.length > 0) {
        console.log("Starting Daily Automation Run...");

        // 1. Identify Due Contacts
        const hasSentMessageToday = (contactId: string) => {
          return logs.some(l =>
            l.contactId === contactId &&
            l.timestamp.startsWith(todayStr) &&
            (l.status === MessageStatus.SENT || l.status === MessageStatus.SCHEDULED)
          );
        };

        // Check if contact was added today (they already got welcome message)
        const wasAddedToday = (contact: Contact) => {
          return contact.joinDate.startsWith(todayStr);
        };

        const dueItems = contacts.map(c => {
          const step = getRecommendedWorkflowStep(c.joinDate, c.category);
          return { contact: c, step };
        })
          .filter((item): item is { contact: Contact, step: WorkflowStep } => item.step !== null)
          .filter(item => !hasSentMessageToday(item.contact.id))
          .filter(item => !wasAddedToday(item.contact)) // ✅ FIX: Skip contacts added today
          .sort((a, b) => (a.step.day - b.step.day));

        if (dueItems.length === 0) {
          localStorage.setItem('shepherd_last_autorun_date', todayStr);
          return;
        }

        // 2. Process
        setAutoRunProgress({ current: 0, total: dueItems.length });
        const newLogs: MessageLog[] = [];
        const waConfig = whatsappService.getConfig();

        for (let i = 0; i < dueItems.length; i++) {
          const { contact, step } = dueItems[i];
          try {
            const content = await generateMessage(contact, step.prompt, resources, aiName, organizationName);

            if (waConfig && contact.phone) {
              // Pass contact_id so message gets saved to database for bridge delivery
              await whatsappService.sendMessage(contact.phone, content, undefined, contact.id);
            }

            newLogs.push({
              id: uuidv4(),
              contactId: contact.id,
              content: content,
              timestamp: new Date().toISOString(),
              status: MessageStatus.SENT,
              type: 'Outbound'
            });
          } catch (e) {
            console.error(`Auto-run failed for ${contact.name}`, e);
          }

          setAutoRunProgress({ current: i + 1, total: dueItems.length });
          await new Promise(r => setTimeout(r, 800));
        }

        setLogs(prev => [...newLogs, ...prev]);
        localStorage.setItem('shepherd_last_autorun_date', todayStr);
        setTimeout(() => setAutoRunProgress(null), 2000);

        if (Notification.permission === "granted") {
          new Notification("Shepherd AI", {
            body: `Automation Complete: Sent ${newLogs.length} messages to due contacts.`,
            icon: "/vite.svg"
          });
        }
      }
    };

    const timeout = setTimeout(runAutomation, 1500);
    return () => clearTimeout(timeout);
  }, [contacts, resources, logs, aiName, organizationName, autoRunEnabled, user]);

  // SCHEDULED MESSAGE DELIVERY ENGINE: Check every minute for due scheduled messages
  useEffect(() => {
    if (!user) return; // Do not run if not logged in

    const checkScheduledMessages = async () => {
      const now = new Date();
      const waConfig = whatsappService.getConfig();

      // Find all messages that are scheduled and due
      const dueMessages = logs.filter(log => {
        if (log.status !== MessageStatus.SCHEDULED || !log.scheduledFor) return false;

        const scheduledTime = new Date(log.scheduledFor);
        return scheduledTime <= now;
      });

      if (dueMessages.length === 0) return;

      console.log(`📬 Found ${dueMessages.length} scheduled messages ready to send...`);

      // Process each due message
      for (const msg of dueMessages) {
        try {
          const contact = contacts.find(c => c.id === msg.contactId);

          // Send via WhatsApp if bridge is connected and contact has phone
          let sendSuccess = true;
          let sendError = '';
          if (waConfig && contact?.phone) {
            const result = await whatsappService.sendMessage(contact.phone, msg.content);
            if (result.success) {
              console.log(`✅ Sent scheduled message to ${contact.name}`);
            } else {
              console.error(`❌ Failed to send scheduled message to ${contact.name}:`, result.error);
              sendSuccess = false;
              sendError = result.error || 'Failed to send';
            }
          }

          // Update message status accordingly
          setLogs(prev => prev.map(l => {
            if (l.id === msg.id) {
              return {
                ...l,
                status: sendSuccess ? MessageStatus.SENT : MessageStatus.FAILED,
                error: sendSuccess ? undefined : sendError,
                timestamp: new Date().toISOString(),
                scheduledFor: undefined
              };
            }
            return l;
          }));

          // Rate limit to avoid spam
          await new Promise(r => setTimeout(r, 500));

        } catch (error) {
          console.error(`Error sending scheduled message:`, error);

          // Mark as failed
          setLogs(prev => prev.map(l => {
            if (l.id === msg.id) {
              return { ...l, status: MessageStatus.FAILED };
            }
            return l;
          }));
        }
      }

      // Notify user
      if (dueMessages.length > 0 && Notification.permission === 'granted') {
        new Notification('Shepherd AI - Scheduled Messages', {
          body: `Sent ${dueMessages.length} scheduled message(s)`,
          icon: '/vite.svg'
        });
      }
    };

    // Check immediately on mount
    checkScheduledMessages();

    // Then check every minute
    const interval = setInterval(checkScheduledMessages, 60000); // 60 seconds

    return () => clearInterval(interval);
  }, [logs, contacts, user]); // Dependencies: logs and contacts

  // Auto-inject 30-Day Plan logic...
  useEffect(() => {
    setResources(prev => {
      const index = prev.findIndex(r => r.title === '30-Day New Convert Follow-Up Plan');
      if (index !== -1) {
        if (prev[index].content !== newConvertPlanContent) {
          const updated = [...prev];
          updated[index] = { ...updated[index], content: newConvertPlanContent, uploadDate: new Date().toISOString() };
          return updated;
        }
        return prev;
      } else {
        return [...prev, { id: '103', title: '30-Day New Convert Follow-Up Plan', type: 'Book', content: newConvertPlanContent, uploadDate: new Date().toISOString() }];
      }
    });
  }, []);

  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  // ===== WHATSAPP WEBSOCKET CONNECTION =====
  // Use ref to hold contacts to avoid stale closures and prevent duplicate triggers
  const contactsRef = React.useRef(contacts);
  React.useEffect(() => { contactsRef.current = contacts; }, [contacts]);

  // Track processed message IDs to prevent duplicates
  const processedMessageIds = React.useRef(new Set<string>());

  const triggerAgentAutoReply = async (
    targetContact: Contact,
    incomingMessageText: string,
    historyLogs: MessageLog[]
  ) => {
    // 1. Check if paused for human handover
    const isPaused = Boolean(
      (targetContact as any).ai_paused_until &&
      new Date((targetContact as any).ai_paused_until).getTime() > Date.now()
    );
    if (isPaused) {
      console.log('[AIAgent] AI paused for contact:', targetContact.name);
      return;
    }

    // 2. Check settings
    const agentSettings = getAgentSettings();
    if (!agentSettings.enabled) {
      console.log('[AIAgent] Auto-reply is disabled in settings');
      return;
    }

    console.log('[AIAgent] Generating reply for:', targetContact.name, 'Mode:', agentSettings.mode);

    try {
      const currentMedia = getMediaFiles();
      const result = await generateAgentReply(
        targetContact,
        incomingMessageText,
        historyLogs,
        resources,
        currentMedia,
        aiName,
        organizationName
      );

      if (!result.reply) {
        console.warn('[AIAgent] Empty reply generated for:', targetContact.name);
        return;
      }

      // Handle booking action
      if (result.action?.type === 'CREATE_BOOKING') {
        const booking = createBooking({
          contactId: targetContact.id,
          contactName: targetContact.name,
          contactPhone: targetContact.phone,
          purpose: result.action.purpose || 'Appointment',
          date: result.action.preferredDate,
          notes: result.action.notes,
        });
        console.log('[AIAgent] Created booking:', booking.id);
        const confirmMsg = formatConfirmationMessage(booking, organizationName);
        result.reply = result.reply + '\n\n' + confirmMsg;
      }

      const suggestion: AgentSuggestion = {
        contactId: targetContact.id,
        reply: result.reply,
        action: result.action,
        generatedAt: new Date().toISOString(),
      };

      if (agentSettings.mode === 'suggest') {
        setSuggestedReplies(prev => ({ ...prev, [targetContact.id]: suggestion }));
        console.log('[AIAgent] Suggestion set for:', targetContact.name);
      } else {
        // Auto-send immediately or after delay
        const delay = Math.max(0, (agentSettings.replyDelay ?? 5)) * 1000;
        if (delay > 0) {
          await new Promise(resolve => setTimeout(resolve, delay));
        }

        const sendResult = await whatsappService.sendMessage(
          targetContact.phone,
          result.reply,
          (targetContact as any).whatsappId,
          targetContact.id
        );

        const autoLog: MessageLog = {
          id: (sendResult as any)?.id || uuidv4(),
          contactId: targetContact.id,
          content: result.reply,
          timestamp: new Date().toISOString(),
          status: sendResult.success !== false ? MessageStatus.SENT : MessageStatus.FAILED,
          type: 'Outbound',
        };
        setLogs(prev => [autoLog, ...prev]);
        console.log('[AIAgent] Auto-sent reply to:', targetContact.name, 'success:', sendResult.success !== false);
      }
    } catch (err) {
      console.error('[AIAgent] Failed to generate/send reply:', err);
    }
  };

  useEffect(() => {
    if (!user) return;

    const waConfig = whatsappService.getConfig();
    if (waConfig && waConfig.provider === 'venom') {
      console.log('🔌 Connecting to WhatsApp bridge WebSocket...');

      whatsappService.connectToIncoming(
        (messageData) => {
          // Filter out group messages - they should be handled separately in Groups feature
          if (messageData.from && messageData.from.includes('@g.us')) {
            console.log('👥 Skipping group message (use Groups feature):', messageData.from);
            return;
          }

          // Deduplicate messages
          const messageKey = `${messageData.from}-${messageData.timestamp}`;
          if (processedMessageIds.current.has(messageKey)) {
            console.log('⏭️ Skipping duplicate message');
            return;
          }
          processedMessageIds.current.add(messageKey);

          console.log('📩 Received WhatsApp message (1-on-1):', messageData);

          const incomingWhatsappId = messageData.from;

          // Improved phone extraction - use realPhone if available, otherwise clean the ID
          let incomingPhone = '';
          if (messageData.realPhone && messageData.realPhone.match(/^\d{10,15}$/)) {
            // realPhone is already clean
            incomingPhone = messageData.realPhone;
          } else {
            // Fallback: extract from whatsappId (remove @c.us, @lid, @g.us, and non-digits)
            incomingPhone = (messageData.phone || messageData.from || '')
              .replace('@c.us', '')
              .replace('@lid', '')
              .replace('@g.us', '')
              .replace(/\D/g, '');
          }

          const incomingContactName = messageData.contactName || ''; // Saved name from their phone
          const incomingPushname = messageData.pushname || ''; // WhatsApp display name

          console.log('📞 Looking for contact with:', {
            whatsappId: incomingWhatsappId,
            phone: incomingPhone,
            realPhone: messageData.realPhone, // Debug: Check if bridge sent this
            contactName: incomingContactName,
            pushname: incomingPushname
          });

          // Use ref to get latest contacts (prevents stale closure)
          const currentContacts = contactsRef.current;

          // 1. First try to match by whatsappId
          let contact = currentContacts.find(c =>
            (c as any).whatsappId && (c as any).whatsappId === incomingWhatsappId
          );

          // 2. If no whatsappId match, try phone matching (require >= 7 digits so empty phones like website leads never match)
          if (!contact && incomingPhone.length >= 7) {
            contact = currentContacts.find(c => {
              const savedPhone = (c.phone || '').replace(/\D/g, '');
              if (savedPhone.length < 7) return false;
              return savedPhone === incomingPhone ||
                savedPhone.endsWith(incomingPhone.slice(-10)) ||
                incomingPhone.endsWith(savedPhone.slice(-10));
            });
          }

          // 3. If still no match, try matching by NAME (contactName or pushname)
          if (!contact && (incomingContactName || incomingPushname)) {
            console.log('🔍 Trying name match with:', { savedContacts: currentContacts.length, incoming: [incomingContactName, incomingPushname] });

            contact = currentContacts.find(c => {
              const savedNameLower = c.name.toLowerCase();
              const incomingNameLower = (incomingContactName || '').toLowerCase();
              const incomingPushnameLower = (incomingPushname || '').toLowerCase();

              // Check if Saved Name is contained in Incoming Names OR Incoming Names contained in Saved Name
              // e.g. "Seye" matches "Oluwaseye" AND "Oluwaseye" matches "Seye"

              const nameMatch = incomingNameLower && (savedNameLower.includes(incomingNameLower) || incomingNameLower.includes(savedNameLower));
              const pushnameMatch = incomingPushnameLower && (savedNameLower.includes(incomingPushnameLower) || incomingPushnameLower.includes(savedNameLower));

              return nameMatch || pushnameMatch;
            });

            if (contact) {
              console.log('✅ Matched by name:', contact.name);
            } else {
              console.log('❌ No name match found among:', currentContacts.map(c => c.name));
            }
          }



          if (contact) {
            console.log('✅ Matched contact:', contact.name);

            // Update whatsappId if not set
            if (!(contact as any).whatsappId && incomingWhatsappId.includes('@')) {
              setContacts(prev => prev.map(c =>
                c.id === contact!.id ? { ...c, whatsappId: incomingWhatsappId } : c
              ));
            }

            const isFromMeMsg = Boolean(messageData.fromMe);
            const mappedAttachmentType = messageData.mediaType?.includes('image')
              ? 'image'
              : messageData.mediaType?.includes('audio')
              ? 'audio'
              : messageData.mediaType?.includes('video')
              ? 'video'
              : 'file';

            const newLog: MessageLog = {
              id: uuidv4(),
              contactId: contact.id,
              content: messageData.body || '[No content]',
              timestamp: new Date((messageData.timestamp || Date.now() / 1000) * 1000).toISOString(),
              status: isFromMeMsg ? MessageStatus.SENT : MessageStatus.RESPONDED,
              type: isFromMeMsg ? 'Outbound' : 'Inbound',
              attachment: messageData.hasMedia && messageData.mediaUrl ? {
                type: mappedAttachmentType as any,
                url: messageData.mediaUrl,
                name: 'attachment'
              } : undefined
            };

            console.log('💾 Adding message to logs state:', {
              logId: newLog.id,
              contactId: contact.id,
              contactName: contact.name,
              content: newLog.content.substring(0, 50) + '...',
              timestamp: newLog.timestamp,
              hasAttachment: !!newLog.attachment
            });

            setLogs(prev => [newLog, ...prev]);

            if (!isFromMeMsg && Notification.permission === 'granted') {
              new Notification(`Message from ${contact.name}`, {
                body: (messageData.body || '').substring(0, 100),
                icon: '/vite.svg'
              });
            }
          } else {
            // Check one more time if contact already exists (avoid race condition)
            const alreadyExists = contactsRef.current.some(c => {
              if ((c as any).whatsappId && (c as any).whatsappId === incomingWhatsappId) return true;
              const savedPhone = (c.phone || '').replace(/\D/g, '');
              return savedPhone.length >= 7 && incomingPhone.length >= 7 && savedPhone.endsWith(incomingPhone.slice(-10));
            });

            if (alreadyExists) {
              console.log('⏭️ Contact already exists, skipping creation');
              return;
            }

            console.log('📱 Creating new contact for:', incomingPhone);
            const newContactId = uuidv4();

            // Use cleaned incomingPhone (realPhone is already validated above)
            const finalPhone = incomingPhone;
            console.log('📱 finalPhone:', finalPhone, '(cleaned from incoming data)');

            // Use their WhatsApp Display Name (Pushname) or Saved Name if available
            // Fallback to phone number for better UX
            let displayName: string;

            if (incomingPushname && incomingPushname.trim()) {
              // Best: Use their WhatsApp display name
              displayName = incomingPushname.trim();
            } else if (incomingContactName && incomingContactName.trim()) {
              // Second: Use saved contact name from their phone
              displayName = incomingContactName.trim();
            } else if (finalPhone && finalPhone.length >= 10) {
              // Third: Use phone number formatted nicely
              displayName = `+${finalPhone}`;
            } else {
              // Last resort: Generic name
              displayName = 'Unknown Contact';
            }

            const newContact: Contact = {
              id: newContactId,
              name: displayName,
              phone: finalPhone,
              email: '',
              category: ContactCategory.NEW_CONVERT, // Default category
              notes: `Auto-created from WhatsApp.${incomingPushname ? ` Display name: ${incomingPushname}` : ''}${incomingContactName ? ` Saved as: ${incomingContactName}` : ''}`,
              joinDate: new Date().toISOString(),
              lastContacted: new Date().toISOString(),
              status: 'Active' as const,
              whatsappId: incomingWhatsappId // Correctly store the LID for replies
            };

            setContacts(prev => [...prev, newContact]);

            const isFromMeMsg = Boolean(messageData.fromMe);
            const mappedAttachmentType = messageData.mediaType?.includes('image')
              ? 'image'
              : messageData.mediaType?.includes('audio')
              ? 'audio'
              : messageData.mediaType?.includes('video')
              ? 'video'
              : 'file';

            const newLog: MessageLog = {
              id: uuidv4(),
              contactId: newContactId,
              content: messageData.body || '[No content]',
              timestamp: new Date((messageData.timestamp || Date.now() / 1000) * 1000).toISOString(),
              status: isFromMeMsg ? MessageStatus.SENT : MessageStatus.RESPONDED,
              type: isFromMeMsg ? 'Outbound' : 'Inbound',
              attachment: messageData.hasMedia && messageData.mediaUrl ? {
                type: mappedAttachmentType as any,
                url: messageData.mediaUrl,
                name: 'attachment'
              } : undefined
            };
            setLogs(prev => [newLog, ...prev]);

            if (!isFromMeMsg && Notification.permission === 'granted') {
              new Notification(`New message from ${newContact.name}`, {
                body: (messageData.body || '').substring(0, 100),
                icon: '/vite.svg'
              });
            }
          }
        },
        (status) => {
          console.log('📡 WhatsApp connection status:', status);
        }
      );

      return () => {
        whatsappService.disconnect();
      };
    }
  }, [user]); // Only depend on user, not contacts




  const handleContactAdded = async (contact: Contact, autoGenerate: boolean) => {
    // Save to backend first
    // The backend will automatically create the Day 0 welcome message if autoGenerate is true
    // and a Day 0 workflow exists for this category
    const success = await storage.saveContact(contact);

    if (!success) {
      alert('Failed to save contact. Please try again.');
      return;
    }

    // Refresh contacts from backend to get the updated list with server ID
    const updatedContacts = await storage.refreshContacts();
    setContacts(updatedContacts);

    if (autoGenerate) {
      // The backend creates the Day 0 message with status "Pending"
      // The bridge will pick it up and send it via WhatsApp
      // Refresh logs to show the pending message in Live Chat
      try {
        const savedContact = updatedContacts.find(c => c.phone === contact.phone) || contact;

        // Refresh logs from backend - now returns properly transformed data
        const backendLogs = await storage.refreshLogs();

        // Merge backend logs with local logs (avoiding duplicates)
        setLogs(prev => {
          const existingIds = new Set(prev.map(l => l.id));
          const newLogs = backendLogs.filter((l: MessageLog) => !existingIds.has(l.id));
          return [...newLogs, ...prev];
        });

        console.log('✅ Day 0 welcome message queued for', savedContact.name, '(will be delivered by bridge)');
      } catch (err) {
        console.error("Failed to refresh logs after contact creation:", err);
        // Don't show error to user - the message was likely created successfully
      }
    }
  };

  const handleAddCategory = (newCategory: string) => {
    if (!categories.includes(newCategory)) {
      setCategories(prev => [...prev, newCategory]);
    }
  };

  const handleLogin = async () => {
    const userData = await authService.getCurrentUser();
    setUser(userData);
    setAuthModalView(null);
  };

  const handleLogout = () => {
    authService.logout();
    setUser(null);
    setAuthModalView(null);
  };

  const NavItem = ({
    to,
    icon: Icon,
    label,
    badge,
    requiredPlan,
    featureId,
    featureName,
    description
  }: {
    to: string;
    icon: any;
    label: string;
    badge?: number;
    requiredPlan?: PlanTier;
    featureId?: string;
    featureName?: string;
    description?: string;
  }) => {
    const location = useLocation();
    const isActive = location.pathname === to;
    const isLocked = !isFeatureAllowed(featureId, requiredPlan);

    const handleClick = (e: React.MouseEvent) => {
      if (isLocked) {
        e.preventDefault();
        setLockedFeatureModal({
          isOpen: true,
          featureName: featureName || label,
          requiredPlan: requiredPlan || 'growth',
          description: description || `Access to ${featureName || label} is restricted for your organization. Contact your administrator or upgrade your subscription plan to unlock full access.`
        });
        return;
      }
      if (window.innerWidth < 768) {
        setSidebarOpen(false);
      }
    };

    return (
      <Link
        to={isLocked ? '#' : to}
        onClick={handleClick}
        className={`flex items-center justify-between px-4 py-3 rounded-xl transition-all duration-200 text-base ${
          isActive && !isLocked
            ? 'font-medium'
            : isLocked
            ? 'opacity-85 hover:opacity-100 hover:bg-white/5 cursor-pointer'
            : 'hover:bg-white/10 cursor-pointer'
        }`}
        style={{
          backgroundColor: isActive && !isLocked ? 'var(--teal-500)' : 'transparent',
          color: isActive && !isLocked ? 'white' : 'var(--teal-100)'
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0 flex items-center justify-center">
            <Icon size={22} />
            {isLocked && !isSidebarOpen && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-400 rounded-full ring-2 ring-forest-500" />
            )}
          </div>
          {isSidebarOpen && <span className="truncate">{label}</span>}
        </div>

        {isSidebarOpen && (
          <div className="flex items-center gap-1.5 shrink-0 ml-2">
            {badge && badge > 0 && !isLocked ? (
              <span className="bg-teal-300 text-forest-900 text-xs font-bold px-2 py-0.5 rounded-full">
                {badge}
              </span>
            ) : null}
            {isLocked && (
              <span className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full flex items-center gap-1 border ${
                requiredPlan === 'enterprise'
                  ? 'bg-purple-500/20 text-purple-200 border-purple-400/40'
                  : 'bg-amber-400/20 text-amber-200 border-amber-400/40'
              }`}>
                <Lock size={10} />
                <span>{requiredPlan === 'enterprise' ? 'Ent' : 'Growth'}</span>
              </span>
            )}
          </div>
        )}
      </Link>
    );
  };

  const PlanProtectedPage = ({
    featureId,
    featureName,
    requiredPlan,
    description,
    children
  }: {
    featureId?: string;
    featureName: string;
    requiredPlan: 'growth' | 'enterprise';
    description: string;
    children: React.ReactNode;
  }) => {
    const isAllowed = isFeatureAllowed(featureId, requiredPlan);
    if (isAllowed) {
      return <>{children}</>;
    }

    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center text-center p-6 max-w-lg mx-auto animate-fade-in">
        <div className="w-16 h-16 rounded-3xl bg-amber-50 text-amber-600 flex items-center justify-center mb-6 ring-8 ring-amber-50 shadow-xs">
          <Lock size={30} />
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-3 bg-amber-100 text-amber-800">
          <Sparkles size={12} />
          {requiredPlan === 'enterprise' ? 'Enterprise & Marketplace Plan' : 'Growth & Omnichannel Plan'}
        </div>
        <h2 className="text-2xl font-bold text-slate-900">
          {featureName} is Restricted
        </h2>
        <p className="text-sm text-slate-500 mt-2 max-w-md leading-relaxed">
          {description}
        </p>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 my-6 text-left w-full shadow-xs">
          <p className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
            Why upgrade to {requiredPlan === 'enterprise' ? 'Enterprise' : 'Growth'}?
          </p>
          {requiredPlan === 'enterprise' ? (
            <ul className="text-xs text-slate-600 space-y-1.5 list-disc list-inside">
              <li>Manage unlimited WhatsApp groups & auto-welcome new members</li>
              <li>Real-time webhook sync for external databases & inventory</li>
              <li>50,000 AI messages per month allowance</li>
              <li>Dedicated account manager & priority SLA</li>
            </ul>
          ) : (
            <ul className="text-xs text-slate-600 space-y-1.5 list-disc list-inside">
              <li>WhatsApp Cloud API + WhatsApp Bridge QR pairing</li>
              <li>Live Chats human takeover dashboard</li>
              <li>Voice note audio transcription powered by Whisper</li>
              <li>Automated multi-step drip workflows</li>
              <li>10,000 AI messages per month allowance</li>
            </ul>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3 w-full justify-center">
          <Link
            to="/billing"
            className="py-3 px-6 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm shadow-md shadow-teal-600/20 active:scale-98 transition-all flex items-center justify-center gap-2"
          >
            <span>Upgrade to {requiredPlan === 'enterprise' ? 'Enterprise (₦500k/mo)' : 'Growth (₦250k/mo)'}</span>
            <ArrowRight size={16} />
          </Link>
          <Link
            to="/billing"
            className="py-3 px-6 rounded-xl border border-slate-200 text-slate-600 font-semibold text-sm hover:bg-slate-50 transition-colors text-center"
          >
            View All Plans
          </Link>
        </div>
      </div>
    );
  };

  // Show loading while checking auth
  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p className="text-slate-600">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    if (authModalView) {
      return (
        <Auth
          onLogin={handleLogin}
          initialView={authModalView}
          onBackToLanding={() => setAuthModalView(null)}
        />
      );
    }
    return <LandingPage onOpenAuth={(view) => setAuthModalView(view)} />;
  }

  return (
    <BrowserRouter>
      <div className="flex h-screen bg-gray-50 font-sans text-gray-900 overflow-hidden">

        {/* Mobile Overlay */}
        {isSidebarOpen && (
          <div
            className="fixed inset-0 bg-black/60 z-40 md:hidden backdrop-blur-xs transition-opacity"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Sidebar */}
        <aside
          className={`${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0 ${isSidebarOpen ? 'w-72' : 'md:w-24 w-72'} transition-all duration-300 flex flex-col z-50 fixed md:relative h-full shadow-2xl md:shadow-none`}
          style={{ backgroundColor: 'var(--forest-500)', color: 'white' }}
        >
          <div className="p-5 h-20 flex items-center justify-between" style={{ borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
            <h1 className="text-2xl font-bold flex items-center gap-2" style={{ color: 'var(--teal-300)' }}>Shepherd AI</h1>
            <button
              onClick={() => setSidebarOpen(!isSidebarOpen)}
              className="p-2 rounded-lg text-teal-200 hover:bg-white/10 transition-colors"
            >
              <Menu size={24} />
            </button>
          </div>
          <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
            <NavItem to="/" icon={LayoutDashboard} label="Dashboard" />
            <NavItem to="/contacts" icon={Users} label="Contacts" />
            <NavItem
              to="/chats"
              icon={MessageCircle}
              label="Live Chats"
              badge={logs.filter(l => l.type === 'Inbound' && l.status !== MessageStatus.RESPONDED).length}
              requiredPlan="growth"
              featureId="live_chats"
              featureName="Live Chats Takeover"
              description="Monitor incoming customer inquiries across WhatsApp and web chat and take over live in real time."
            />
            <NavItem to="/catalog" icon={Package} label="Catalog & Offerings" />
            <NavItem to="/widget" icon={Globe} label="Website Widget" />
            <NavItem to="/billing" icon={CreditCard} label="Subscription" />
            <NavItem to="/bookings" icon={Calendar} label="Bookings" />
            <NavItem
              to="/library"
              icon={Bot}
              label="Media Library"
              requiredPlan="growth"
              featureId="voice_notes"
              featureName="Media Library & Attachments"
              description="Upload brochures, catalogs, PDFs, and audio notes to auto-send to your leads on WhatsApp."
            />
            <NavItem to="/knowledge" icon={BookOpen} label="Knowledge Base" />
            <NavItem
              to="/workflows"
              icon={Zap}
              label="Workflows"
              requiredPlan="growth"
              featureId="workflows"
              featureName="Automated Workflows"
              description="Schedule automated multi-day follow-up tracks, drip sequences, and automatic check-ins."
            />
            <NavItem
              to="/groups"
              icon={Users}
              label="Groups"
              requiredPlan="enterprise"
              featureId="groups"
              featureName="WhatsApp Community Groups"
              description="Manage multiple WhatsApp groups, broadcast announcements, and auto-welcome new members as they join."
            />
            <NavItem
              to="/campaigns"
              icon={Send}
              label="Generate & Send"
              requiredPlan="growth"
              featureId="campaigns"
              featureName="Bulk Campaigns & Blasts"
              description="Generate personalized AI messages and broadcast them across your WhatsApp contact list."
            />
            <NavItem to="/settings" icon={SettingsIcon} label="Settings" />
            {isSuperAdmin && (
              <NavItem to="/admin" icon={Shield} label="Super Admin" />
            )}
          </nav>

          <div className="p-4" style={{ borderTop: '1px solid rgba(255,255,255,0.1)' }}>
            <button onClick={handleLogout} className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-colors text-base text-red-400 hover:bg-white/10`}>
              <LogOut size={22} />
              {isSidebarOpen && <span>Sign Out</span>}
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 overflow-auto relative">
          <header className="h-16 md:h-20 flex items-center px-4 md:px-8 justify-between sticky top-0 z-10" style={{ backgroundColor: 'var(--forest-500)', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
            <div className="flex items-center gap-3">
              {/* Mobile Menu Button */}
              <button
                onClick={() => setSidebarOpen(true)}
                className="md:hidden p-2 hover:bg-white/10 rounded-lg transition-colors"
              >
                <Menu size={24} className="text-white" />
              </button>
              <h2 className="text-lg md:text-xl font-semibold text-white truncate">Shepherd AI</h2>
            </div>
            <div className="flex items-center gap-4">
              <div className="hidden md:flex flex-col items-end mr-2">
                <span className="text-sm font-bold text-white">{user?.name || 'User'}</span>
                <span className="text-xs text-teal-100">{user?.email || ''}</span>
              </div>
              <div className="bg-teal-400 text-forest-900 px-4 py-1.5 rounded-full text-sm md:text-base font-medium">
                {contacts.length} Contacts
              </div>
              <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center text-slate-600 font-bold text-lg">{(user?.name || 'U').charAt(0).toUpperCase()}</div>
            </div>
          </header>

          <div className="p-4 md:p-8 pb-20 md:pb-8 max-w-7xl mx-auto">
            <Routes>
              <Route path="/" element={<Dashboard contacts={contacts} logs={logs} resources={resources} organizationName={organizationName} />} />
              <Route path="/contacts" element={<ContactsManager contacts={contacts} setContacts={setContacts} onAddContact={handleContactAdded} categories={categories} onAddCategory={handleAddCategory} />} />
              <Route path="/chats" element={
                <PlanProtectedPage
                  featureId="live_chats"
                  featureName="Live Chats Takeover"
                  requiredPlan="growth"
                  description="Monitor incoming customer inquiries across WhatsApp and web chat and take over live in real time."
                >
                  <LiveChats
                    contacts={contacts}
                    logs={logs}
                    setLogs={setLogs}
                    suggestedReplies={suggestedReplies}
                    onClearSuggestion={(contactId) => setSuggestedReplies(prev => { const n = {...prev}; delete n[contactId]; return n; })}
                    onRegenerateSuggestion={(contactId) => {
                      const contact = contacts.find(c => c.id === contactId);
                      if (!contact) return;
                      const history = logs.filter(l => l.contactId === contactId);
                      const media = getMediaFiles();
                      setSuggestedReplies(prev => { const n = {...prev}; delete n[contactId]; return n; });
                      generateAgentReply(contact, '(regenerate)', history, resources, media, aiName, organizationName)
                        .then(result => {
                          if (result.reply) setSuggestedReplies(prev => ({ ...prev, [contactId]: { contactId, reply: result.reply, action: result.action, generatedAt: new Date().toISOString() } }));
                        }).catch(console.error);
                    }}
                    organizationName={organizationName}
                    mediaFiles={mediaFiles}
                  />
                </PlanProtectedPage>
              } />
              <Route path="/catalog" element={<CatalogManager />} />
              <Route path="/widget" element={<WidgetConfigurator />} />
              <Route path="/billing" element={<SubscriptionBilling />} />
              <Route path="/bookings" element={<Bookings />} />
              <Route path="/library" element={
                <PlanProtectedPage
                  featureId="voice_notes"
                  featureName="Media Library & Attachments"
                  requiredPlan="growth"
                  description="Upload brochures, catalogs, PDFs, and audio notes to auto-send to your leads on WhatsApp."
                >
                  <MediaLibrary />
                </PlanProtectedPage>
              } />
              <Route path="/knowledge" element={<KnowledgeBase resources={resources} setResources={setResources} />} />
              <Route path="/workflows" element={
                <PlanProtectedPage
                  featureId="workflows"
                  featureName="Automated Workflows"
                  requiredPlan="growth"
                  description="Schedule automated multi-day follow-up tracks, drip sequences, and automatic check-ins."
                >
                  <WorkflowsManager />
                </PlanProtectedPage>
              } />
              <Route path="/groups" element={
                <PlanProtectedPage
                  featureId="groups"
                  featureName="WhatsApp Community Groups"
                  requiredPlan="enterprise"
                  description="Manage multiple WhatsApp groups, broadcast announcements, and auto-welcome new members as they join."
                >
                  <Groups />
                </PlanProtectedPage>
              } />
              <Route path="/campaigns" element={
                <PlanProtectedPage
                  featureId="campaigns"
                  featureName="Bulk Campaigns & Blasts"
                  requiredPlan="growth"
                  description="Generate personalized AI messages and broadcast them across your WhatsApp contact list."
                >
                  <CampaignScheduler contacts={contacts} resources={resources} logs={logs} setLogs={setLogs} aiName={aiName} organizationName={organizationName} categories={categories} />
                </PlanProtectedPage>
              } />
              <Route path="/settings" element={<Settings
                aiName={aiName}
                setAiName={setAiName}
                organizationName={organizationName}
                setOrganizationName={setOrganizationName}
                autoRunEnabled={autoRunEnabled}
                setAutoRunEnabled={setAutoRunEnabled}
                businessType={businessType}
                setBusinessType={(val) => { setBusinessType(val); localStorage.setItem('shepherd_business_type', val); }}
                userPlan={userPlan}
                customPermissions={customPermissions}
              />} />
              {isSuperAdmin && (
                <Route path="/admin" element={<SuperAdminDashboard />} />
              )}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>

          {autoRunProgress && (
            <div className="fixed bottom-6 right-6 bg-slate-800 text-white p-4 rounded-lg shadow-xl z-50 flex items-center gap-4 animate-fade-in w-80">
              <Loader2 className="animate-spin text-primary-400" size={24} />
              <div className="flex-1">
                <p className="text-sm font-bold">Auto-Running Workflows...</p>
                <p className="text-xs text-slate-400">Processing {autoRunProgress.current} of {autoRunProgress.total}</p>
                <div className="w-full h-1.5 bg-slate-600 rounded-full mt-2 overflow-hidden">
                  <div
                    className="h-full bg-primary-500 transition-all duration-300"
                    style={{ width: `${(autoRunProgress.current / autoRunProgress.total) * 100}%` }}
                  ></div>
                </div>
              </div>
            </div>
          )}
        </main>

        <MobileBottomNav />

        {/* Feature Lock Upgrade Modal */}
        {lockedFeatureModal && lockedFeatureModal.isOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
            <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-slate-100 relative animate-scale-up">
              <button
                type="button"
                onClick={() => setLockedFeatureModal(null)}
                className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-2 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>

              <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mb-4 ring-8 ring-amber-50/50">
                <Lock size={24} />
              </div>

              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-2 bg-amber-100 text-amber-800">
                <Sparkles size={12} />
                {lockedFeatureModal.requiredPlan === 'enterprise' ? 'Enterprise Tier Feature' : 'Growth Tier Feature'}
              </div>

              <h3 className="text-xl font-bold text-slate-900">
                Unlock {lockedFeatureModal.featureName}
              </h3>

              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                {lockedFeatureModal.description}
              </p>

              <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 my-5 space-y-2 text-xs text-slate-700">
                <p className="font-semibold text-slate-900">
                  Included in {lockedFeatureModal.requiredPlan === 'enterprise' ? 'Enterprise & Marketplace (₦500k/mo)' : 'Growth & Omnichannel (₦250k/mo)'}:
                </p>
                {lockedFeatureModal.requiredPlan === 'enterprise' ? (
                  <ul className="space-y-1.5 list-disc list-inside text-slate-600">
                    <li>WhatsApp Groups auto-welcome & blasts</li>
                    <li>Real-time external API catalog sync</li>
                    <li>50,000 AI messages / month</li>
                    <li>Dedicated account manager & 99.9% SLA</li>
                  </ul>
                ) : (
                  <ul className="space-y-1.5 list-disc list-inside text-slate-600">
                    <li>WhatsApp Cloud API + WhatsApp Bridge QR pairing</li>
                    <li>Live Chats human takeover dashboard</li>
                    <li>Voice note speech transcription (Whisper)</li>
                    <li>Automated Workflows & Broadcasts</li>
                    <li>10,000 AI messages / month</li>
                  </ul>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <Link
                  to="/billing"
                  onClick={() => setLockedFeatureModal(null)}
                  className="flex-1 py-3 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm text-center shadow-md shadow-teal-600/20 active:scale-98 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Upgrade to {lockedFeatureModal.requiredPlan === 'enterprise' ? 'Enterprise' : 'Growth'}</span>
                  <ArrowRight size={16} />
                </Link>
                <button
                  type="button"
                  onClick={() => setLockedFeatureModal(null)}
                  className="py-3 px-4 rounded-xl border border-slate-200 text-slate-600 font-semibold text-sm hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Maybe Later
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </BrowserRouter>
  );
}

export default App;
