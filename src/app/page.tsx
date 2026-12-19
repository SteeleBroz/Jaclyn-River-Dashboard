'use client'

import React, { useEffect, useState, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { buildImport, buildStudyPromptV2, CHATGPT_URL, fixItMessage, localISO as ffLocalISO, parsePack, SUBJECTS as FF_SUBJECTS } from '@/lib/ff-study'
import { supabase, Folder, Task, CalendarEvent, WeeklyNote, DashboardSettings, GroceryItem, IdeaItem, ThumbEquityItem, LifeAdminCard, ParkingLotCard, CardItem, RoadmapTask, WeeklyMission, BillNote, RoadmapPhase, RoadmapMilestone, PromptCard, DayPlan, TimeBlock, BlockOption, DayTarget, ShoppingItem, HydrationLog, LibraryCard, LibraryFile, LibraryChecklistItem, FinancialCard, AbundanceEntry, FOLDERS_TABLE, TASKS_TABLE } from '@/lib/supabase'

const DAYS = ['monday','tuesday','wednesday','thursday','friday','saturday','sunday','overflow'] as const
const DAY_LABELS: Record<string, string> = {
  monday:'Mon', tuesday:'Tue', wednesday:'Wed', thursday:'Thu',
  friday:'Fri', saturday:'Sat', sunday:'Sun', overflow:'Overflow'
}
const PRIORITY_COLORS: Record<string, string> = {
  high: 'bg-red-500', medium: 'bg-yellow-500', low: 'bg-blue-500'
}

const ROADMAP_PHASES = [
  {
    name: 'Phase 1 – Cleanout Cash + Brand Transition',
    goal: 'Clear youth-performance inventory, generate cash, and bridge from apparel/products toward tools and digital support.',
    milestones: ['Emails Finalized & Scheduled', 'Site Sale-Ready', 'Cleanout Ads Running', '“What’s Next” Bridge Live']
  },
  {
    name: 'Phase 2 – App Launch + Offer Validation',
    goal: 'Launch and validate the Family Sports Scheduler app.',
    milestones: ['Landing Page Clear & Parent-Focused', 'App Email Campaign Built', 'Initial Users & Feedback', 'One repeatable doorway from the existing audience']
  },
  {
    name: 'Phase 3 – Distribution Engine + Digital Storefront',
    goal: 'Build repeatable digital-product visibility and sales flow.',
    milestones: ['Etsy / marketplace listings', 'Referral / ambassador path', 'One consistent traffic source', 'Unified storefront feel']
  }
] as const

// Get week dates for a specific date in NY timezone
const getWeekDates = (referenceDate: Date) => {
  // Create a new Date to avoid mutating the original
  const workingDate = new Date(referenceDate)
  
  // Convert to NY timezone and get the day
  const nyDateStr = workingDate.toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) // YYYY-MM-DD format
  const nyDate = new Date(nyDateStr + 'T12:00:00') // Parse as local date at noon to avoid timezone shifts
  const currentDay = nyDate.getDay()
  
  // Calculate Monday of this week
  const startOfWeek = new Date(nyDate)
  startOfWeek.setDate(nyDate.getDate() - (currentDay === 0 ? 6 : currentDay - 1)) // Monday start
  
  const weekDates = []
  for (let i = 0; i < 7; i++) {
    const date = new Date(startOfWeek)
    date.setDate(startOfWeek.getDate() + i)
    weekDates.push(date)
  }
  
  const weekStart = weekDates[0].toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })
  const weekEnd = weekDates[6].toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })
  
  return {
    dates: weekDates,
    weekRange: `${weekStart} - ${weekEnd}`,
    weekStartDate: startOfWeek.toISOString().split('T')[0] // Monday as YYYY-MM-DD
  }
}

export default function Home() {
  const router = useRouter()
  const [folders, setFolders] = useState<Folder[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [weeklyNotes, setWeeklyNotes] = useState<WeeklyNote[]>([])
  const [activeTab, setActiveTab] = useState<'today' | 'week' | 'roadmap' | 'life-admin' | 'parking-lot' | 'calendar' | 'thumb-equity' | 'nutrition' | 'library' | 'financial' | 'more' | 'home' | 'ideas'>('home')
  const [currentMonth, setCurrentMonth] = useState(new Date())
  const [calendarView, setCalendarView] = useState<'month' | 'week' | 'day' | 'year'>('month')
  const [calendarDate, setCalendarDate] = useState(new Date())
  const [hideCompleted, setHideCompleted] = useState<Record<string, boolean>>(() => {
    if (typeof window !== 'undefined') {
      return {
        jaclyn: localStorage.getItem('hideCompleted_jaclyn') === 'true',
        river: localStorage.getItem('hideCompleted_river') === 'true', 
        digest: false, 
        sendouts: false 
      }
    }
    return { jaclyn: false, river: false, digest: false, sendouts: false }
  })
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null)
  const [hidePastThisWeek, setHidePastThisWeek] = useState(true)
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  
  // Drag & Drop state for weekly tasks
  const [draggedTask, setDraggedTask] = useState<Task | null>(null)
  const [draggedElement, setDraggedElement] = useState<HTMLElement | null>(null)
  
  // Grocery List state
  const [groceryItems, setGroceryItems] = useState<GroceryItem[]>([])
  const [draggedGroceryItem, setDraggedGroceryItem] = useState<GroceryItem | null>(null)
  const [draggedGroceryElement, setDraggedGroceryElement] = useState<HTMLElement | null>(null)
  const [hideCheckedGrocery, setHideCheckedGrocery] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('hideCheckedGrocery') === 'true'
    }
    return false
  })
  
  // Ideas state
  const [ideaItems, setIdeaItems] = useState<IdeaItem[]>([])
  const [draggedIdea, setDraggedIdea] = useState<IdeaItem | null>(null)
  const [draggedIdeaElement, setDraggedIdeaElement] = useState<HTMLElement | null>(null)
  const [hideCompletedIdeas, setHideCompletedIdeas] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('hideCompletedIdeas') === 'true'
    }
    return false
  })
  
  // Thumb Equity state
  const [thumbEquityItems, setThumbEquityItems] = useState<ThumbEquityItem[]>([])
  const [thumbEquityLoading, setThumbEquityLoading] = useState(false)
  const [expandedBackup, setExpandedBackup] = useState<Record<number, boolean>>({})
  const [yesterdayThreads, setYesterdayThreads] = useState<ThumbEquityItem[]>([])
  const [dismissedThreads, setDismissedThreads] = useState<Set<number>>(new Set())
  const [yesterdayExpanded, setYesterdayExpanded] = useState(false)
  const [weeklyPulse, setWeeklyPulse] = useState<{ total: number; completed: number; rate: number; strongestPool: string; strongestRate: number; repeatConnections: string[] } | null>(null)
  const [weeklyPulseDismissed, setWeeklyPulseDismissed] = useState(false)
  const [captionInputs, setCaptionInputs] = useState<Record<number, string>>({})
  const [generatingComment, setGeneratingComment] = useState<Record<number, boolean>>({})
  const [generatedComments, setGeneratedComments] = useState<Record<number, string>>({})
  const [captionExpanded, setCaptionExpanded] = useState<Record<number, boolean>>({})
  const [uploadedImages, setUploadedImages] = useState<Record<number, { base64: string; mimeType: string; preview: string }>>({})
  const [selectedDate, setSelectedDate] = useState(() =>
    new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
  )

  // Daily Digest state
  const [dailyDigest, setDailyDigest] = useState<{
    date: string;
    item_world: string;
    item_culture: string; 
    item_prosports: string;
    item_tampa: string;
    item_athlete: string;
    read_world: boolean;
    read_culture: boolean;
    read_prosports: boolean;
    read_tampa: boolean;
    read_athlete: boolean;
  } | null>(null)
  const [savedDigestItems, setSavedDigestItems] = useState<{
    id: number;
    date_saved: string;
    category: string;
    text: string;
    source_url?: string;
    notes?: string;
  }[]>([])
  const [savedFilter, setSavedFilter] = useState<string>('All')
  const [hideRead, setHideRead] = useState<boolean>(true)
  
  // Send Outs state
  const [sendOuts, setSendOuts] = useState<{
    date: string;
    message_stryker: string | null;
    message_jet: string | null;
    message_parents: string | null;
    message_friends: string | null;
    sent_stryker: boolean;
    sent_jet: boolean;
    sent_parents: boolean;
    sent_friends: boolean;
  } | null>(null)
  const [savedSendOuts, setSavedSendOuts] = useState<{
    id: number;
    category: string;
    text: string;
    date_saved: string;
  }[]>([])
  const [hideSent, setHideSent] = useState<boolean>(true)
  
  // Hide past events state
  const [hidePastEvents, setHidePastEvents] = useState<boolean>(true)
  
  // Temporary debug state for mobile
  const [debugInfo, setDebugInfo] = useState<string>('')
  
  // Recurring event state
  const [recurrenceType, setRecurrenceType] = useState<'none' | 'weekly' | 'every4weeks'>('none')
  const [weeklyDays, setWeeklyDays] = useState<string[]>([])
  const [recurrenceEndType, setRecurrenceEndType] = useState<'date' | 'count'>('date')
  const [recurrenceEndDate, setRecurrenceEndDate] = useState<string>('')
  const [recurrenceCount, setRecurrenceCount] = useState<number>(10)
  
  // Settings panel state
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [hiddenTabs, setHiddenTabs] = useState<string[]>([]) // Loaded from user_prefs
  const DEFAULT_TAB_ORDER = ['today','week','life-admin','parking-lot','roadmap','library','financial','calendar','thumb-equity','nutrition']
  const [tabOrder, setTabOrder] = useState<string[]>(DEFAULT_TAB_ORDER)

  // Admin Mode state
  const [adminMode, setAdminMode] = useState<boolean>(false)
  const [dashboardSettings, setDashboardSettings] = useState<DashboardSettings | null>(null)
  const [editingVision, setEditingVision] = useState<boolean>(false)
  const [editingHeader, setEditingHeader] = useState<boolean>(false)
  const [visionText, setVisionText] = useState<string>('')
  const [headerWords, setHeaderWords] = useState<string>('')
  const [uploadingImage, setUploadingImage] = useState<boolean>(false)
  const headerWordsRef = useRef<HTMLDivElement>(null)
  const tapCountRef = useRef<number>(0)
  const tapTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  // STEELE LIFE v2 state
  const [missionRollover, setMissionRollover] = useState<{taskId: number; action: 'continue' | 'shrink' | 'moveback' | 'blocked' | null} | null>(null)
  const [billsFriday, setBillsFriday] = useState<boolean>(false)
  const [fridayReviewChecked, setFridayReviewChecked] = useState<Record<string, boolean>>({})
  const [enoughForTodayChecked, setEnoughForTodayChecked] = useState<Record<string, boolean>>({})
  const [showEnoughCompleted, setShowEnoughCompleted] = useState(false)
  const [weekendCards, setWeekendCards] = useState<{
    marriage: { phrase: string; full: string } | null;
    sons: { phrase: string; full: string } | null;
    healing: { phrase: string; full: string } | null;
    sports: string | null;
    gratitude: { phrase: string; full: string } | null;
  }>({ marriage: null, sons: null, healing: null, sports: null, gratitude: null })
  const [weekendCardsLoading, setWeekendCardsLoading] = useState(false)
  const [weekendCardsError, setWeekendCardsError] = useState(false)
  const weekendCardsLoadedRef = useRef(false)
  const [weekendAudioUrl, setWeekendAudioUrl] = useState<string | null>(null)
  const [weekendAudioLoading, setWeekendAudioLoading] = useState(false)
  const [weekendAudioError, setWeekendAudioError] = useState(false)
  const weekendAudioRef = useRef<HTMLAudioElement | null>(null)
  const [weekendAudioPlaying, setWeekendAudioPlaying] = useState(false)
  const [phaseProgress, setPhaseProgress] = useState<Record<string, boolean>>({})
  const [parkingLotCards, setParkingLotCards] = useState<{id: string; bucket: 'Vacations'|'Family Fun Ideas'|'Movies'|'Shows'|'Medical'|'Unsorted'; title: string; description: string; notes: string; tag: string; created_at: string}[]>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('parkingLotCards')
      return stored ? JSON.parse(stored) : []
    }
    return []
  })
  const [addingParkingCard, setAddingParkingCard] = useState<{bucket: string} | null>(null)
  const [newCardTitle, setNewCardTitle] = useState('')
  const [newCardDesc, setNewCardDesc] = useState('')
  const [newCardTag, setNewCardTag] = useState('New Idea')
  const [expandedParkingCard, setExpandedParkingCard] = useState<string | null>(null)
  const [moreForTodayExpanded, setMoreForTodayExpanded] = useState<Record<string, boolean>>({})

  // v2.1 state
  const [lifeAdminCards, setLifeAdminCards] = useState<LifeAdminCard[]>([])
  const [parkingLotDBCards, setParkingLotDBCards] = useState<ParkingLotCard[]>([])
  const [roadmapTasks, setRoadmapTasks] = useState<RoadmapTask[]>([])
  const [roadmapPhases, setRoadmapPhases] = useState<RoadmapPhase[]>([])
  const [roadmapMilestones, setRoadmapMilestones] = useState<RoadmapMilestone[]>([])
  const [promptCards, setPromptCards] = useState<PromptCard[]>([])

  // Nutrition state
  const [dayPlans, setDayPlans] = useState<DayPlan[]>([])
  const [timeBlocks, setTimeBlocks] = useState<TimeBlock[]>([])
  const [blockOptions, setBlockOptions] = useState<BlockOption[]>([])
  const [dayTargets, setDayTargets] = useState<DayTarget[]>([])
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>([])
  const [hydrationLog, setHydrationLog] = useState<HydrationLog | null>(null)
  const [nutritionLoaded, setNutritionLoaded] = useState(false)
  const [activeDayPlanId, setActiveDayPlanId] = useState<string | null>(null)
  // Non-Pickle / Work toggle per card: 'home' | 'work'
  const [nonPickleVariant, setNonPickleVariant] = useState<'home' | 'work'>('home')
  // Edit mode per day card
  const [editingDayPlanId, setEditingDayPlanId] = useState<string | null>(null)
  // Inline add/edit block
  const [addingBlockForPlan, setAddingBlockForPlan] = useState<string | null>(null)
  const [newBlockTime, setNewBlockTime] = useState('')
  const [newBlockTitle, setNewBlockTitle] = useState('')
  const [newBlockNote, setNewBlockNote] = useState('')
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null)
  const [editingBlockData, setEditingBlockData] = useState<{time:string;title:string;note:string} | null>(null)
  // Add option inline
  const [addingOptionForBlock, setAddingOptionForBlock] = useState<string | null>(null)
  const [newOptionLabel, setNewOptionLabel] = useState('')
  const [editingOptionId, setEditingOptionId] = useState<string | null>(null)
  const [editingOptionLabel, setEditingOptionLabel] = useState('')
  // Shopping
  const [addingShoppingItem, setAddingShoppingItem] = useState<{store:'costco'|'publix';category:string} | null>(null)
  const [newShoppingName, setNewShoppingName] = useState('')
  const [editingShoppingId, setEditingShoppingId] = useState<string | null>(null)
  const [editingShoppingName, setEditingShoppingName] = useState('')
  const [addingCategory, setAddingCategory] = useState<'costco'|'publix'|null>(null)
  const [newCategoryName, setNewCategoryName] = useState('')

  // Roadmap phase/milestone editing state
  const [editingPhaseId, setEditingPhaseId] = useState<number | null>(null)
  const [editingPhaseValue, setEditingPhaseValue] = useState('')
  const [editingPhaseGoal, setEditingPhaseGoal] = useState('')
  const [addingPhase, setAddingPhase] = useState(false)
  const [newPhaseName, setNewPhaseName] = useState('')
  const [newPhaseGoal, setNewPhaseGoal] = useState('')
  const [addingMilestone, setAddingMilestoneForPhase] = useState<number | null>(null) // phase_id
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('')
  const [editingMilestoneId, setEditingMilestoneId] = useState<number | null>(null)
  const [editingMilestoneValue, setEditingMilestoneValue] = useState('')

  // Prompt library editing state
  const [editingPromptId, setEditingPromptId] = useState<number | null>(null)
  const [editingPromptTitle, setEditingPromptTitle] = useState('')
  const [editingPromptText, setEditingPromptText] = useState('')
  const [addingPrompt, setAddingPrompt] = useState(false)
  const [newPromptTitle, setNewPromptTitle] = useState('')
  const [newPromptText, setNewPromptText] = useState('')
  const [lifeAdminLoading, setLifeAdminLoading] = useState(false)
  const [showDoneColumn, setShowDoneColumn] = useState(false)
  const [editingLifeCard, setEditingLifeCard] = useState<LifeAdminCard | null>(null)
  const [editingParkingCard, setEditingParkingCard] = useState<ParkingLotCard | null>(null)
  // Card checklist items (shared across both tabs)
  const [cardItems, setCardItems] = useState<CardItem[]>([])
  const [expandedCardItems, setExpandedCardItems] = useState<Record<string, boolean>>({})
  const [addingItemForCard, setAddingItemForCard] = useState<string | null>(null) // key: `${tab}-${id}`
  const [newItemLabel, setNewItemLabel] = useState('')
  const [editingItemId, setEditingItemId] = useState<string | null>(null)
  const [editingItemLabel, setEditingItemLabel] = useState('')
  const [editingRoadmapTask, setEditingRoadmapTask] = useState<RoadmapTask | null>(null)
  const [addingLifeCard, setAddingLifeCard] = useState<{column: string} | null>(null)
  const [newLifeCardTitle, setNewLifeCardTitle] = useState('')
  const [newLifeCardNotes, setNewLifeCardNotes] = useState('')
  const [addingRoadmapTask, setAddingRoadmapTask] = useState<{phaseIndex: number; milestoneIndex: number} | null>(null)
  const [newRoadmapTaskTitle, setNewRoadmapTaskTitle] = useState('')
  const [dragOverColumn, setDragOverColumn] = useState<string | null>(null)
  const [dragOverBucket, setDragOverBucket] = useState<string | null>(null)
  // Drag state for life-admin and parking-lot cards
  const [draggingLifeCardId, setDraggingLifeCardId] = useState<number | null>(null)
  const [draggingFinCardId, setDraggingFinCardId] = useState<number | null>(null)
  const [draggingItemId, setDraggingItemId] = useState<string | null>(null)
  const [lifeChecklistCols, setLifeChecklistCols] = useState<Record<string, boolean>>({})
  const [peekLifeCards, setPeekLifeCards] = useState<Record<string, boolean>>({})
  // Abundance tracker
  const DEFAULT_ABUNDANCE_SOURCES = ['Work/Paycheck', 'Business (SteeleBroz)', 'Gift', 'Freebie', 'Tips', 'Winnings', 'Refund/Cashback', 'Other']
  const [abundance, setAbundance] = useState<AbundanceEntry[]>([])
  // My List (redesign step 2)
  type MyListItem = { id: string; title: string; notes: string | null; due_date: string | null; done: boolean; done_at: string | null; sort_order: number; source: string; source_ref: string | null; top_rank: number | null; list_key: string; created_at: string; updated_at: string }
  const [myList, setMyList] = useState<MyListItem[]>([])
  const [myListNew, setMyListNew] = useState('')
  const [myListEditId, setMyListEditId] = useState<string | null>(null)
  const [myListDateId, setMyListDateId] = useState<string | null>(null)
  const [myListShowDone, setMyListShowDone] = useState(false)
  const [myDragId, setMyDragId] = useState<string | null>(null)
  const [myOverId, setMyOverId] = useState<string | null>(null)
  const [myListShowAll, setMyListShowAll] = useState(false)
  const [myWorkingOpen, setMyWorkingOpen] = useState(false)
  const [myLaterOpen, setMyLaterOpen] = useState(false)
  const [myAddText, setMyAddText] = useState<Record<string, string>>({})
  const [top3Over, setTop3Over] = useState(false)
  const [ideasOpenCat, setIdeasOpenCat] = useState<string | null>(null)
  const [ideaSnooze, setIdeaSnooze] = useState<Record<string, string>>({})
  const [iowLaterOpen, setIowLaterOpen] = useState(false)
  const [iowShowAll, setIowShowAll] = useState(false)
  const [iowOpen, setIowOpen] = useState(false)
  type RiverItem = { id: string; subject: string; sender: string | null; summary: string | null; action: string | null; due_date: string | null; gmail_url: string | null; mailbox: string | null; received_at: string | null; done: boolean; created_at: string; kind: string | null; priority: string | null; event_date: string | null; folder: string | null; move_to: string | null; unsubscribe?: boolean; unsubscribe_applied_at?: string | null; event_time?: string | null; location?: string | null; bring?: string | null; sign_by?: string | null; sports?: Record<string, string> | null; kid?: string | null; calendar_type?: string | null; calendar_ref?: string | null }
  const [riverFolders, setRiverFolders] = useState<string[]>([])
  const [riverView, setRiverView] = useState<'coming' | 'sorted' | null>(null)
  const [riverDoneOpen, setRiverDoneOpen] = useState(false)
  type SportsEv = { id: number; backend_id: string; child_name: string | null; sport: string | null; team_name: string | null; event_type: string | null; event_date: string; event_time: string | null; time_to_arrive?: string | null; location?: string | null; field_court?: string | null; uniform?: string | null; game_details?: string | null; game_1_time?: string | null; game_2_time?: string | null; game_3_time?: string | null; event_link?: string | null; hotel_link?: string | null; chaperone?: string | null }
  const [sportsEvents, setSportsEvents] = useState<SportsEv[]>([])
  const [showSports, setShowSports] = useState(true)
  const [showSchool, setShowSchool] = useState(true)
  const [schoolOpenId, setSchoolOpenId] = useState<string | null>(null)
  const [schoolFormOpen, setSchoolFormOpen] = useState(false)
  const [calFilter, setCalFilter] = useState<'events' | 'all' | 'school' | 'sports'>('events')
  const [weekFilter, setWeekFilter] = useState<'events' | 'all' | 'school' | 'sports'>('events')
  const [weekMobileOpen, setWeekMobileOpen] = useState(false)
  const [schoolDetailId, setSchoolDetailId] = useState<string | null>(null)
  const [schoolForm, setSchoolForm] = useState<Record<string, string>>({})
  const [schoolSaving, setSchoolSaving] = useState(false)
  const [sportsDetail, setSportsDetail] = useState<SportsEv | null>(null)
  const [sportsFormOpen, setSportsFormOpen] = useState(false)
  const [sportsForm, setSportsForm] = useState<Record<string, string>>({})
  const [sportsSaving, setSportsSaving] = useState<string | null>(null)
  // Fast Forward study guides
  type FFLearner = { id: string; name: string; grade: number | null }
  type FFPack = { id: string; learner_id: string; subject: string; title: string; test_date: string }
  const [ffData, setFfData] = useState<{ learners: FFLearner[]; packs: FFPack[]; ready: boolean }>({ learners: [], packs: [], ready: false })
  const [ffOpen, setFfOpen] = useState(false)
  const [ffForm, setFfForm] = useState<{ learner_id: string; subject: string; test_date: string; pasted: string }>({ learner_id: '', subject: 'Social Studies', test_date: '', pasted: '' })
  const [ffErrors, setFfErrors] = useState<string[]>([])
  const [ffSaving, setFfSaving] = useState(false)
  const [ffPosted, setFfPosted] = useState('')
  const [ffCopied, setFfCopied] = useState('')
  const [riverOffOpen, setRiverOffOpen] = useState(false)
  const [calAdding, setCalAdding] = useState<string | null>(null)
  type Reminder = { id: string; item_id: string | null; text: string; remind_at: string; sent_at: string | null }
  const [reminders, setReminders] = useState<Reminder[]>([])
  type SportsChange = { id: string; summary: string; status: string; created_at: string; child_name: string | null }
  const [sportsChanges, setSportsChanges] = useState<SportsChange[]>([])
  const [sportsChangeBusy, setSportsChangeBusy] = useState('')
  const [remForm, setRemForm] = useState<{ itemId: string; editId?: string; text: string; at: string; fromList?: boolean } | null>(null)
  const [remSaving, setRemSaving] = useState(false)
  const [remSentOpen, setRemSentOpen] = useState(false)
  useEffect(() => {
    const load = () => fetch('/api/reminders', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(d => { if (d) setReminders(d.reminders || []) }).catch(() => {})
    load()
    const t = setInterval(() => { if (document.visibilityState === 'visible') load() }, 120000)
    const onVis = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onVis)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVis) }
  }, [])
  const [riverOpenId, setRiverOpenId] = useState<string | null>(null)
  const [riverItems, setRiverItems] = useState<RiverItem[]>([])
  const [riverLoaded, setRiverLoaded] = useState(false)
  const [riverShowAll, setRiverShowAll] = useState(false)
  const [ideasNew, setIdeasNew] = useState('')
  const [ideasAdded, setIdeasAdded] = useState<string[]>([])
  const [ideasNewCard, setIdeasNewCard] = useState('')
  const [ideasStepFor, setIdeasStepFor] = useState<string | null>(null)
  const [ideasStepText, setIdeasStepText] = useState('')
  const [ideaEditKey, setIdeaEditKey] = useState<string | null>(null)
  const [ideaEditNotesKey, setIdeaEditNotesKey] = useState<string | null>(null)
  const [ideaEditStepId, setIdeaEditStepId] = useState<string | null>(null)
  const [ideaDragKey, setIdeaDragKey] = useState<string | null>(null)
  const [ideaOverKey, setIdeaOverKey] = useState<string | null>(null)
  const [abundanceSources, setAbundanceSources] = useState<string[]>(DEFAULT_ABUNDANCE_SOURCES)
  const [abKind, setAbKind] = useState<'cash' | 'item'>('cash')
  const [abAmount, setAbAmount] = useState('')
  const [abItem, setAbItem] = useState('')
  const [abEst, setAbEst] = useState('')
  const [abSource, setAbSource] = useState('Work/Paycheck')
  const [abDate, setAbDate] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }))
  const [abNote, setAbNote] = useState('')
  const [abSaving, setAbSaving] = useState(false)
  const [abFlash, setAbFlash] = useState(false)
  const [abRange, setAbRange] = useState<'month' | 'year' | 'all'>('month')
  const [abIncludePaychecks, setAbIncludePaychecks] = useState(true)
  const [editingAbId, setEditingAbId] = useState<string | null>(null)
  const [abEditDraft, setAbEditDraft] = useState<AbundanceEntry | null>(null)
  const [newAbSource, setNewAbSource] = useState('')
  const [dragOverItemId, setDragOverItemId] = useState<string | null>(null)
  const [dragOverFinCardId, setDragOverFinCardId] = useState<number | null>(null)
  const [dragOverLifeCardId, setDragOverLifeCardId] = useState<number | null>(null)
  const [draggingParkingCardId, setDraggingParkingCardId] = useState<number | null>(null)
  const [dragOverParkingCardId, setDragOverParkingCardId] = useState<number | null>(null)
  // Library state
  const [libraryCards, setLibraryCards] = useState<LibraryCard[]>([])
  const [libraryFiles, setLibraryFiles] = useState<LibraryFile[]>([])
  const [libraryLoaded, setLibraryLoaded] = useState(false)
  const [addingLibraryCard, setAddingLibraryCard] = useState<string | null>(null)
  const [newLibCardTitle, setNewLibCardTitle] = useState('')
  const [newLibCardBody, setNewLibCardBody] = useState('')
  const [editingLibraryCard, setEditingLibraryCard] = useState<LibraryCard | null>(null)
  const [viewingLibraryFile, setViewingLibraryFile] = useState<LibraryFile | null>(null)
  const [libChecklist, setLibChecklist] = useState<LibraryChecklistItem[]>([])
  const [addingLibItemForCard, setAddingLibItemForCard] = useState<string | null>(null)
  const [newLibItemLabel, setNewLibItemLabel] = useState('')
  const [editingLibItemId, setEditingLibItemId] = useState<string | null>(null)
  const [uploadingForCard, setUploadingForCard] = useState<string | null>(null)
  const [libraryUploadError, setLibraryUploadError] = useState<string | null>(null)
  // Financial tab state
  const [financialCards, setFinancialCards] = useState<FinancialCard[]>([])
  const [financialLoaded, setFinancialLoaded] = useState(false)
  const [financialLocked, setFinancialLocked] = useState(true)
  const [financialPinInput, setFinancialPinInput] = useState('')
  const [finCategoryLabels, setFinCategoryLabels] = useState<Record<string,string>>({})
  const [editingFinCatLabel, setEditingFinCatLabel] = useState<string | null>(null)
  const [finCatLabelDraft, setFinCatLabelDraft] = useState('')
  const [financialPinError, setFinancialPinError] = useState(false)
  const [financialActiveCategory, setFinancialActiveCategory] = useState('00')
  const [addingFinancialCard, setAddingFinancialCard] = useState<string | null>(null)
  const [newFinCardTitle, setNewFinCardTitle] = useState('')
  const [newFinCardNotes, setNewFinCardNotes] = useState('')
  const [editingFinancialCard, setEditingFinancialCard] = useState<FinancialCard | null>(null)
  const [showChangePinModal, setShowChangePinModal] = useState(false)
  const [changePinCurrent, setChangePinCurrent] = useState('')
  const [changePinNew, setChangePinNew] = useState('')
  const [changePinError, setChangePinError] = useState('')
  const [freedomValue, setFreedomValue] = useState(0) // current position in dollars, snaps to 5K
  const freedomDragRef = useRef<HTMLDivElement>(null)
  // Timer state
  const [activeTimers, setActiveTimers] = useState<Record<string, {seconds: number; running: boolean; preset: number; startTime?: number}>>({})
  const timerIntervalRef = useRef<Record<string, NodeJS.Timeout>>({})
  const prefsLoadedRef = useRef(false)
  const [editingTimerKey, setEditingTimerKey] = useState<string | null>(null)
  const [editingTimerInput, setEditingTimerInput] = useState('')

  // v2.2 state
  const [weeklyMissions, setWeeklyMissions] = useState<WeeklyMission[]>([])
  const [billNotes, setBillNotes] = useState<BillNote[]>([])
  const [addingMission, setAddingMission] = useState(false)
  const [newMissionTitle, setNewMissionTitle] = useState('')
  const [newMissionFromRoadmap, setNewMissionFromRoadmap] = useState(false)
  const [editingBillNote, setEditingBillNote] = useState<BillNote | null>(null)
  const [newBillNoteContent, setNewBillNoteContent] = useState('')
  const [addingBillNote, setAddingBillNote] = useState(false)
  const [fridayMissionReview, setFridayMissionReview] = useState<Record<number, 'done' | 'roll' | 'remove' | null>>({})
  const [pickingNextMissions, setPickingNextMissions] = useState(false)
  const [pickingMissionSlot, setPickingMissionSlot] = useState<number | null>(null)

  // Week navigation state - persist across page refreshes
  const [selectedWeek, setSelectedWeek] = useState<Date>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('selectedWeek')
      if (stored) {
        const date = new Date(stored)
        if (!isNaN(date.getTime())) {
          return date
        }
      }
    }
    return new Date()
  })

  // Save selectedWeek to localStorage when it changes
  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('selectedWeek', selectedWeek.toISOString())
    }
  }, [selectedWeek])

  // Sync billsFriday to Supabase
  useEffect(() => {
    if (!prefsLoadedRef.current) return
    supabase.from('user_prefs').upsert({ key: 'billsFriday', value: billsFriday, updated_at: new Date().toISOString() }).then(() => {})
  }, [billsFriday])

  // Sync fridayReviewChecked to Supabase
  useEffect(() => {
    if (!prefsLoadedRef.current) return
    supabase.from('user_prefs').upsert({ key: 'fridayReviewChecked', value: fridayReviewChecked, updated_at: new Date().toISOString() }).then(() => {})
  }, [fridayReviewChecked])

  // Sync enoughForTodayChecked to Supabase
  useEffect(() => {
    if (!prefsLoadedRef.current) return
    supabase.from('user_prefs').upsert({ key: 'enoughForTodayChecked', value: enoughForTodayChecked, updated_at: new Date().toISOString() }).then(() => {})
  }, [enoughForTodayChecked])

  // Sync phaseProgress to Supabase
  useEffect(() => {
    if (!prefsLoadedRef.current) return
    supabase.from('user_prefs').upsert({ key: 'phaseProgress', value: phaseProgress, updated_at: new Date().toISOString() }).then(() => {})
  }, [phaseProgress])

  // Persist parkingLotCards
  useEffect(() => {
    if (typeof window !== 'undefined') localStorage.setItem('parkingLotCards', JSON.stringify(parkingLotCards))
  }, [parkingLotCards])

  // Fetch weekend cards when on a weekend
  useEffect(() => {
    const day = new Date().toLocaleDateString('en-US', { weekday: 'long', timeZone: 'America/New_York' })
    if (day === 'Saturday' || day === 'Sunday') {
      if (weekendCardsLoadedRef.current) return
      weekendCardsLoadedRef.current = true
      setWeekendCardsLoading(true)
      fetch('/api/weekend-cards')
        .then(r => r.json())
        .then(data => { setWeekendCards(data); setWeekendCardsLoading(false) })
        .catch(() => { setWeekendCardsError(true); setWeekendCardsLoading(false) })
    }
  }, [])

  // Events saved without a time are stored at 12:00, treat that as "no time" so no fake time shows
  const realEventTime = (t?: string) => (!t || t === '12:00') ? undefined : t
  const fetchData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setSyncing(true)
    try {
      const { weekStartDate } = getWeekDates(selectedWeek)
      console.log('🔍 Selected Week:', selectedWeek.toISOString())
      console.log('🔍 Computed week_start for query:', weekStartDate)
      
      const [{ data: f }, { data: t }, { data: e }, { data: n }, groceryResult, ideaResult] = await Promise.all([
        supabase.from(FOLDERS_TABLE).select('*').order('id'),
        supabase.from(TASKS_TABLE)
          .select('*')
          .eq('week_start', weekStartDate), // Only exact week match - no fallback
        supabase.from('posts').select('*').eq('platform', 'calendar').order('scheduled_for'),
        supabase.from('posts').select('*').eq('platform', 'weekly-notes').order('created_at', { ascending: false }),
        supabase.from('grocery_items').select('*').order('sort_order').then(
          result => result, 
          error => ({ data: null, error }) // Handle missing table gracefully
        ),
        supabase.from('ideas_items').select('*').order('list_key, sort_order').then(
          result => result,
          error => ({ data: null, error }) // Handle missing table gracefully
        )
      ])
      if (f) setFolders(f)
      if (t) {
        console.log('🔍 Raw tasks from DB:', t.length, 'tasks')
        console.log('🔍 First task sample:', t[0])
        
        // Map existing schema to expected dashboard format
        const mappedTasks = t.map(task => ({
          ...task,
          owner: task.assignee,
          completed: !!task.completed_at,
          notes: task.description,
          day_of_week: task.day_of_week || 'monday', // Use stored value or default
          board: task.assignee === 'jaclyn' ? 'jaclyn' : 'river',
          // DON'T override sort_order - preserve DB value
          week_start: task.week_start // Don't override - use exact DB value
        }))
        
        console.log('📥 FETCHED TASKS with sort_order:', mappedTasks.map(t => ({ 
          id: t.id, 
          title: t.title, 
          sort_order: t.sort_order 
        })))
        setTasks(mappedTasks)
        console.log('🔍 Mapped tasks:', mappedTasks.length, 'tasks for week', weekStartDate)
      }
      if (e) {
        // Map posts table to calendar events
        const mappedEvents = e.map(post => {          
          // Parse scheduled_for for start time
          const date = post.scheduled_for?.split('T')[0] || new Date().toISOString().split('T')[0]
          const time = realEventTime(post.scheduled_for?.split('T')[1]?.substring(0, 5))
          
          return {
            id: post.id,
            title: post.title,
            description: post.content || '', // Raw content as description
            folder: post.folder || 'PERSONAL', // Folder name for color coding
            date,
            time,
            endTime: undefined, // End time disabled for now
            created_at: post.created_at
          }
        })
        setEvents(mappedEvents)
      }
      if (n) {
        // Map posts table to weekly notes
        const mappedNotes = n.map(post => ({
          id: post.id,
          content: post.content || '',
          author: post.folder || '',
          week_start: post.title || '',
          created_at: post.created_at,
          seen: post.status === 'seen'
        }))
        setWeeklyNotes(mappedNotes)
      }
      if (groceryResult.data) {
        setGroceryItems(groceryResult.data)
      } else if (groceryResult.error) {
        console.warn('Grocery items table not found - please create it:', groceryResult.error.message)
        setGroceryItems([]) // Set empty array as fallback
      }
      if (ideaResult.data) {
        setIdeaItems(ideaResult.data)
      } else if (ideaResult.error) {
        console.warn('Ideas items table not found - please create it:', ideaResult.error.message)
        setIdeaItems([]) // Set empty array as fallback
      }
    } catch (error) {
      console.error('Error fetching data:', error)
    } finally {
      setLoading(false)
      setSyncing(false)
    }
  }, [selectedWeek]) // Include selectedWeek in dependencies

  // Week navigation functions
  const navigateWeek = (direction: 'prev' | 'next') => {
    setSelectedWeek(prev => {
      const newWeek = new Date(prev)
      newWeek.setDate(prev.getDate() + (direction === 'next' ? 7 : -7))
      return newWeek
    })
  }

  const goToCurrentWeek = () => {
    setSelectedWeek(new Date())
  }

  // Dashboard Settings functions
  const fetchDashboardSettings = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('dashboard_settings')
        .select('*')
        .eq('id', 1)
        .single()
      
      if (error) {
        console.warn('Dashboard settings not available:', error)
        // Set default values if table doesn't exist yet
        setDashboardSettings({
          id: 1,
          vision_statement: 'Living with purpose, intention, love, and calm. Building wealth, deep connections, and time freedom while raising boys into confident, disciplined men.',
          header_words: 'FAMILY · WEALTH · LOVE · CONNECTION · HEALTH · PEACE · HAPPINESS',
          profile_image_url: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        return
      }
      
      if (data) {
        setDashboardSettings(data)
        setVisionText(data.vision_statement)
        setHeaderWords(data.header_words)
      }
    } catch (error) {
      console.warn('Failed to fetch dashboard settings:', error)
    }
  }, [])

  const fetchV21Data = useCallback(async () => {
    try {
      const [lifeRes, parkRes, roadRes, cardItemsRes] = await Promise.all([
        supabase.from('life_admin_cards').select('*').order('sort_order').order('created_at', { ascending: false }),
        supabase.from('parking_lot_cards').select('*').order('sort_order').order('created_at', { ascending: false }),
        supabase.from('roadmap_tasks').select('*').order('phase_index').order('milestone_index').order('sort_order'),
        supabase.from('card_items').select('*').order('sort_order')
      ])
      if (lifeRes.data) setLifeAdminCards(lifeRes.data)
      if (parkRes.data) setParkingLotDBCards(parkRes.data)
      if (roadRes.data) setRoadmapTasks(roadRes.data)
      if (cardItemsRes.data) setCardItems(cardItemsRes.data)
    } catch (e) {
      console.warn('v2.1 data fetch error:', e)
    }
  }, [])

  const fetchV22Data = useCallback(async () => {
    try {
      // Get current week's Monday in NY timezone
      const nyNow = new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) + 'T12:00:00')
      const day = nyNow.getDay()
      const monday = new Date(nyNow)
      monday.setDate(nyNow.getDate() - (day === 0 ? 6 : day - 1))
      const weekStart = monday.toISOString().split('T')[0]

      // Also get previous week in case of rollover
      const prevMonday = new Date(monday)
      prevMonday.setDate(monday.getDate() - 7)
      const prevWeekStart = prevMonday.toISOString().split('T')[0]

      const [missRes, billRes, prefsRes, phasesRes, milestonesRes, promptsRes] = await Promise.all([
        supabase.from('weekly_missions').select('*').gte('week_start', prevWeekStart).order('week_start').order('slot').order('sort_order'),
        supabase.from('bills_notes').select('*').order('sort_order'),
        supabase.from('user_prefs').select('*'),
        supabase.from('roadmap_phases').select('*').order('sort_order'),
        supabase.from('roadmap_milestones').select('*').order('sort_order'),
        supabase.from('prompt_library').select('*').order('sort_order')
      ])
      if (phasesRes.data) setRoadmapPhases(phasesRes.data)
      if (milestonesRes.data) setRoadmapMilestones(milestonesRes.data)
      if (promptsRes.data) setPromptCards(promptsRes.data)
      if (missRes.data) setWeeklyMissions(missRes.data)
      if (billRes.data) setBillNotes(billRes.data)
      if (prefsRes.data) {
        prefsRes.data.forEach((row: { key: string; value: unknown }) => {
          if (row.key === 'billsFriday') setBillsFriday(row.value === true || row.value === 'true')
          if (row.key === 'enoughForTodayChecked') {
            const val = row.value as Record<string, boolean>
            // Filter to only keep today's entries
            const todayKey = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
            const filtered: Record<string, boolean> = {}
            Object.keys(val).forEach(k => { if (k.startsWith(todayKey)) filtered[k] = val[k] })
            setEnoughForTodayChecked(filtered)
          }
          if (row.key === 'fridayReviewChecked') setFridayReviewChecked(row.value as Record<string, boolean>)
          if (row.key === 'phaseProgress') setPhaseProgress(row.value as Record<string, boolean>)
          if (row.key === 'hiddenTabs' && Array.isArray(row.value)) setHiddenTabs(row.value as string[])
          if (row.key === 'tabOrder' && Array.isArray(row.value)) setTabOrder(row.value as string[])
          if (row.key === 'freedom_tracker_value' && typeof row.value === 'number') setFreedomValue(row.value)
          if (row.key === 'finCategoryLabels' && row.value && typeof row.value === 'object') setFinCategoryLabels(row.value as Record<string,string>)
          if (row.key === 'lifeAdminChecklistCols' && row.value && typeof row.value === 'object') setLifeChecklistCols(row.value as Record<string, boolean>)
          if (row.key === 'abundanceSources' && Array.isArray(row.value) && row.value.length > 0) setAbundanceSources(row.value as string[])
          if (row.key === 'abundanceIncludePaychecks' && typeof row.value === 'boolean') setAbIncludePaychecks(row.value)
        })
        // Restore any running timers from Supabase
        const timerRows = (prefsRes.data || []).filter((r: {key: string; value: unknown}) => r.key.startsWith('timer_start_'))
        timerRows.forEach((row: {key: string; value: {startTime: number; preset: number}}) => {
          const timerKey = row.key.replace('timer_start_', '')
          const { startTime, preset } = row.value
          const presetSeconds = preset * 60
          const elapsed = Math.floor((Date.now() - startTime) / 1000)
          const remaining = Math.max(0, presetSeconds - elapsed)
          if (remaining > 0) {
            // Timer still has time left — restore it
            setActiveTimers(prev => ({ ...prev, [timerKey]: { seconds: remaining, running: true, preset, startTime } }))
            if (timerIntervalRef.current[timerKey]) clearInterval(timerIntervalRef.current[timerKey])
            timerIntervalRef.current[timerKey] = setInterval(() => {
              const elapsedNow = Math.floor((Date.now() - startTime) / 1000)
              const remainingNow = Math.max(0, presetSeconds - elapsedNow)
              setActiveTimers(prev => {
                if (!prev[timerKey]?.running) return prev
                if (remainingNow <= 0) {
                  clearInterval(timerIntervalRef.current[timerKey])
                  supabase.from('user_prefs').delete().match({ key: `timer_start_${timerKey}` }).then(() => {})
                  return { ...prev, [timerKey]: { ...prev[timerKey], seconds: 0, running: false } }
                }
                return { ...prev, [timerKey]: { ...prev[timerKey], seconds: remainingNow } }
              })
            }, 1000)
          } else {
            // Timer expired while away — clean it up
            supabase.from('user_prefs').delete().match({ key: `timer_start_${timerKey}` }).then(() => {})
          }
        })
        prefsLoadedRef.current = true
      }
    } catch (e) {
      console.warn('v2.2 data fetch error:', e)
    }
  }, [])

  // Nutrition fetch
  const fetchNutritionData = useCallback(async () => {
    if (nutritionLoaded) return
    try {
      const todayNY = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
      const [plansRes, blocksRes, optionsRes, targetsRes, itemsRes, hydRes] = await Promise.all([
        supabase.from('day_plans').select('*').order('sort_order'),
        supabase.from('time_blocks').select('*').order('sort_order'),
        supabase.from('block_options').select('*').order('sort_order'),
        supabase.from('day_targets').select('*'),
        supabase.from('shopping_items').select('*').order('category_sort_order').order('sort_order'),
        supabase.from('hydration_log').select('*').eq('log_date', todayNY).maybeSingle()
      ])
      if (plansRes.data) setDayPlans(plansRes.data)
      if (blocksRes.data) setTimeBlocks(blocksRes.data)
      if (optionsRes.data) setBlockOptions(optionsRes.data)
      if (targetsRes.data) setDayTargets(targetsRes.data)
      if (itemsRes.data) setShoppingItems(itemsRes.data)
      if (hydRes.data) setHydrationLog(hydRes.data)
      setNutritionLoaded(true)
    } catch (e) {
      console.warn('Nutrition fetch error:', e)
    }
  }, [nutritionLoaded])

  // Library fetch (lazy — only on tab activation)
  const fetchLibraryData = useCallback(async () => {
    if (libraryLoaded) return
    try {
      const [cardsRes, filesRes, checkRes] = await Promise.all([
        supabase.from('library_cards').select('*').order('sort_order').order('created_at'),
        supabase.from('library_files').select('*').order('sort_order'),
        supabase.from('library_checklist').select('*').order('sort_order')
      ])
      if (cardsRes.data) setLibraryCards(cardsRes.data)
      if (filesRes.data) setLibraryFiles(filesRes.data)
      if (checkRes.data) setLibChecklist(checkRes.data)
      setLibraryLoaded(true)
    } catch (e) {
      console.warn('Library fetch error:', e)
    }
  }, [libraryLoaded])

  // Financial fetch (lazy — only after unlock)
  useEffect(() => {
    if (abundanceSources.length && !abundanceSources.includes(abSource)) setAbSource(abundanceSources[0])
  }, [abundanceSources, abSource])

  // Abundance log (needed on Life Admin and Financial)
  useEffect(() => {
    supabase.from('abundance_log').select('*').order('received_on').order('created_at').then(({ data }) => {
      if (data) setAbundance(data as AbundanceEntry[])
    })
    supabase.from('my_list').select('*').order('sort_order').order('created_at').then(({ data }) => {
      if (data) setMyList(data as MyListItem[])
    })
    loadSports()
    loadStudy()
    try { if (localStorage.getItem('sl_show_sports') === 'off') setShowSports(false) } catch {}
    try { if (localStorage.getItem('sl_show_school') === 'off') setShowSchool(false) } catch {}
    try { const v = localStorage.getItem('sl_cal_filter2'); if (v === 'all' || v === 'school' || v === 'sports') setCalFilter(v) } catch {}
    try { const v = localStorage.getItem('sl_week_filter2'); if (v === 'all' || v === 'school' || v === 'sports') setWeekFilter(v) } catch {}
    reloadRiver()
    supabase.from('idea_snooze').select('ref, until').then(({ data }) => {
      if (data) setIdeaSnooze(Object.fromEntries((data as { ref: string; until: string }[]).map(r => [r.ref, r.until])))
    })
  }, [])

  const fetchFinancialData = useCallback(async () => {
    if (financialLoaded) return
    try {
      const { data } = await supabase.from('financial_cards').select('*').order('sort_order').order('created_at')
      if (data) setFinancialCards(data)
      setFinancialLoaded(true)
    } catch (e) {
      console.warn('Financial fetch error:', e)
    }
  }, [financialLoaded])

  // Admin Mode functions
  const handleHeaderWordsClick = () => {
    tapCountRef.current += 1
    
    // Clear existing timeout
    if (tapTimeoutRef.current) {
      clearTimeout(tapTimeoutRef.current)
    }
    
    // Set timeout to reset tap count
    tapTimeoutRef.current = setTimeout(() => {
      tapCountRef.current = 0
    }, 500) // 500ms window for triple-tap
    
    // Check for triple-tap
    if (tapCountRef.current >= 3) {
      setAdminMode(!adminMode)
      tapCountRef.current = 0
      if (tapTimeoutRef.current) {
        clearTimeout(tapTimeoutRef.current)
      }
    }
  }

  const saveVisionStatement = async () => {
    if (!dashboardSettings) return
    
    try {
      const { error } = await supabase
        .from('dashboard_settings')
        .update({
          vision_statement: visionText,
          updated_at: new Date().toISOString()
        })
        .eq('id', 1)
      
      if (error) throw error
      
      setDashboardSettings(prev => prev ? { ...prev, vision_statement: visionText } : null)
      setEditingVision(false)
    } catch (error) {
      console.error('Failed to save vision statement:', error)
      alert('Failed to save vision statement. Please try again.')
    }
  }

  const saveHeaderWords = async () => {
    if (!dashboardSettings) return
    
    try {
      const { error } = await supabase
        .from('dashboard_settings')
        .update({
          header_words: headerWords,
          updated_at: new Date().toISOString()
        })
        .eq('id', 1)
      
      if (error) throw error
      
      setDashboardSettings(prev => prev ? { ...prev, header_words: headerWords } : null)
      setEditingHeader(false)
    } catch (error) {
      console.error('Failed to save header words:', error)
      alert('Failed to save header words. Please try again.')
    }
  }

  const handleImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    
    // Validate file type
    if (!file.type.startsWith('image/')) {
      alert('Please select an image file.')
      return
    }
    
    // Validate file size (2MB limit)
    if (file.size > 2 * 1024 * 1024) {
      alert('Image size must be less than 2MB.')
      return
    }
    
    setUploadingImage(true)
    
    try {
      // Generate unique filename
      const timestamp = Date.now()
      const extension = file.name.split('.').pop()
      const filename = `profile/family-${timestamp}.${extension}`
      
      // Upload to Supabase Storage
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('dashboard-assets')
        .upload(filename, file, {
          cacheControl: '3600',
          upsert: false
        })
      
      if (uploadError) throw uploadError
      
      // Get public URL
      const { data: urlData } = supabase.storage
        .from('dashboard-assets')
        .getPublicUrl(filename)
      
      if (!urlData.publicUrl) throw new Error('Failed to get public URL')
      
      // Update dashboard settings
      const { error: updateError } = await supabase
        .from('dashboard_settings')
        .update({
          profile_image_url: urlData.publicUrl,
          updated_at: new Date().toISOString()
        })
        .eq('id', 1)
      
      if (updateError) throw updateError
      
      setDashboardSettings(prev => prev ? { 
        ...prev, 
        profile_image_url: urlData.publicUrl 
      } : null)
      
    } catch (error) {
      console.error('Failed to upload image:', error)
      alert('Failed to upload image. Please try again.')
    } finally {
      setUploadingImage(false)
    }
  }

  // NY Timezone Helpers
  const toNYDateKey = (scheduled_for: string) => {
    // Parse UTC timestamp and convert to NY date (YYYY-MM-DD)
    const utcDate = new Date(scheduled_for)
    const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' })
    return formatter.format(utcDate) // Returns YYYY-MM-DD in NY timezone
  }

  const toNYTimeDisplay = (scheduled_for: string) => {
    // Parse UTC timestamp and convert to NY time display (h:mm AM/PM)
    const utcDate = new Date(scheduled_for)
    return utcDate.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit', 
      hour12: true,
      timeZone: 'America/New_York'
    })
  }

  // Date helpers for America/New_York timezone
  const getTodayNY = () => {
    const now = new Date()
    // Use Intl.DateTimeFormat to avoid timezone shift issues
    const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' })
    return formatter.format(now) // Returns YYYY-MM-DD directly
  }

  const getCurrentNYTime = () => {
    const now = new Date()
    return new Date(now.toLocaleString('en-US', { timeZone: 'America/New_York' }))
  }

  const isPastEvent = (event: CalendarEvent) => {
    const currentNY = getCurrentNYTime()
    
    // Use end time if available, otherwise start time
    let cutoffTime = event.time || '12:00' // Default to noon if no start time
    if (event.endTime) {
      cutoffTime = event.endTime
    }
    
    // Combine event date with cutoff time
    const eventCutoff = new Date(`${event.date}T${cutoffTime}:00`)
    return currentNY > eventCutoff
  }

  const isPastDay = (dayDate: string) => {
    const todayNY = getTodayNY()
    return dayDate < todayNY
  }

  const formatDateNY = (dateString: string) => {
    // Parse date and format in NY timezone
    const date = new Date(dateString + 'T12:00:00') // Add noon to avoid timezone edge cases
    return date.toLocaleDateString('en-US', { 
      weekday: 'long', 
      month: 'short', 
      day: 'numeric',
      timeZone: 'America/New_York'
    })
  }

  const formatEventTime = (time24: string) => {
    // Convert 24-hour format (HH:mm) to 12-hour format with AM/PM
    const [hours, minutes] = time24.split(':')
    
    // Create a date in a neutral way to avoid timezone shift issues
    const date = new Date(2000, 0, 1, parseInt(hours), parseInt(minutes), 0, 0)
    
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit', 
      hour12: true
    })
  }

  // Duplicate isPastEvent function removed

  // Daily Digest functions
  const fetchDigestData = useCallback(async () => {
    try {
      // Fetch today's digest using NY timezone
      const todayNY = getTodayNY()
      console.log('Daily Digest - Querying for NY date:', todayNY)
      const { data: digestData } = await supabase
        .from('daily_digest_today')
        .select('*')
        .eq('date', todayNY)
        .single()
      
      if (digestData) {
        setDailyDigest(digestData)
      }
      
      // Fetch saved items
      const { data: savedData } = await supabase
        .from('saved_digest_items')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50)
      
      if (savedData) {
        setSavedDigestItems(savedData)
      }
    } catch (error) {
      console.warn('Daily digest data not available:', error)
      // Fail silently - digest feature is optional
    }
  }, [])

  const saveDigestItem = async (text: string, category: string) => {
    try {
      const { data, error } = await supabase
        .from('saved_digest_items')
        .insert({
          text,
          category,
          date_saved: getTodayNY()
        })
        .select()
        .single()
      
      if (error) throw error
      
      if (data) {
        setSavedDigestItems(prev => [data, ...prev])
      }
    } catch (error) {
      console.error('Failed to save digest item:', error)
      alert('Failed to save item. Please try again.')
    }
  }

  const markDigestItemRead = async (category: string, isRead: boolean) => {
    if (!dailyDigest) return
    
    try {
      // Proper mapping from category to database field
      const categoryToReadField: Record<string, string> = {
        'World': 'read_world',
        'Culture': 'read_culture',
        'Pro Sports': 'read_prosports',
        'Tampa Local': 'read_tampa',
        'Athlete Dev': 'read_athlete'
      }
      
      const readField = categoryToReadField[category]
      if (!readField) {
        console.error('Unknown category for read field:', category)
        return
      }
      
      const { error } = await supabase
        .from('daily_digest_today')
        .update({ [readField]: isRead })
        .eq('date', dailyDigest.date)
      
      if (error) throw error
      
      setDailyDigest(prev => prev ? { ...prev, [readField]: isRead } : null)
    } catch (error) {
      console.error('Failed to mark item as read:', error)
    }
  }

  const deleteSavedItem = async (itemId: number) => {
    if (!confirm('Delete this saved item?')) return
    
    try {
      const { error } = await supabase
        .from('saved_digest_items')
        .delete()
        .eq('id', itemId)
      
      if (error) throw error
      
      setSavedDigestItems(prev => prev.filter(item => item.id !== itemId))
    } catch (error) {
      console.error('Failed to delete saved item:', error)
      alert('Failed to delete item. Please try again.')
    }
  }

  // Send Outs functions
  const fetchSendOutsData = useCallback(async () => {
    try {
      // Fetch today's send outs using NY timezone
      const todayNY = getTodayNY()
      console.log('Send Outs - Querying for NY date:', todayNY)
      const { data: sendOutsData } = await supabase
        .from('send_out_today')
        .select('*')
        .eq('date', todayNY)
        .single()
      
      if (sendOutsData) {
        setSendOuts(sendOutsData)
      }
      
      // Fetch saved send outs
      const { data: savedData } = await supabase
        .from('saved_send_outs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50)
      
      if (savedData) {
        setSavedSendOuts(savedData)
      }
    } catch (error) {
      console.warn('Send outs data not available:', error)
      // Fail silently - send outs feature is optional
    }
  }, [])

  const saveSendOutMessage = async (text: string, category: string) => {
    try {
      const { data, error } = await supabase
        .from('saved_send_outs')
        .insert({
          text,
          category,
          date_saved: getTodayNY()
        })
        .select()
        .single()
      
      if (error) throw error
      
      if (data) {
        setSavedSendOuts(prev => [data, ...prev])
      }
    } catch (error) {
      console.error('Failed to save send out message:', error)
      alert('Failed to save message. Please try again.')
    }
  }

  const markSendOutSent = async (recipient: string, isSent: boolean) => {
    if (!sendOuts) return
    
    try {
      const sentField = `sent_${recipient.toLowerCase()}`
      const { error } = await supabase
        .from('send_out_today')
        .update({ [sentField]: isSent })
        .eq('date', sendOuts.date)
      
      if (error) throw error
      
      setSendOuts(prev => prev ? { ...prev, [sentField]: isSent } : null)
    } catch (error) {
      console.error('Failed to mark send out as sent:', error)
    }
  }

  const deleteSavedSendOut = async (itemId: number) => {
    if (!confirm('Delete this saved message?')) return
    
    try {
      const { error } = await supabase
        .from('saved_send_outs')
        .delete()
        .eq('id', itemId)
      
      if (error) throw error
      
      setSavedSendOuts(prev => prev.filter(item => item.id !== itemId))
    } catch (error) {
      console.error('Failed to delete saved send out:', error)
      alert('Failed to delete message. Please try again.')
    }
  }

  // Thumb Equity functions
  const fetchThumbEquity = useCallback(async () => {
    setThumbEquityLoading(true)
    try {
      const { data } = await supabase
        .from('thumb_equity_daily')
        .select('*')
        .eq('date', selectedDate)
        .order('sort_order')
      if (data) setThumbEquityItems(data)

      // Fetch yesterday's completed items relative to selectedDate
      const prevDay = new Date(selectedDate + 'T12:00:00')
      prevDay.setDate(prevDay.getDate() - 1)
      const yesterdayStr = prevDay.toISOString().slice(0, 10)
      const { data: yData } = await supabase
        .from('thumb_equity_daily')
        .select('*')
        .eq('date', yesterdayStr)
        .eq('completed', true)
        .limit(4)
      if (yData) setYesterdayThreads(yData)

      // Monday Weekly Pulse — fetch last week's data if today is Monday
      const now = new Date()
      const nyDay = parseInt(now.toLocaleDateString('en-US', { weekday: 'narrow', timeZone: 'America/New_York' }).length > 0 ? String(new Date(now.toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) + 'T12:00:00').getDay()) : '0')
      if (nyDay === 1) {
        // Last Monday = 7 days ago, Last Friday = 3 days ago
        const lastMonday = new Date(now)
        lastMonday.setDate(lastMonday.getDate() - 7)
        const lastFriday = new Date(now)
        lastFriday.setDate(lastFriday.getDate() - 3)
        const lastMondayStr = lastMonday.toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
        const lastFridayStr = lastFriday.toLocaleDateString('en-CA', { timeZone: 'America/New_York' })

        const { data: weekData } = await supabase
          .from('thumb_equity_daily')
          .select('*')
          .gte('date', lastMondayStr)
          .lte('date', lastFridayStr)

        if (weekData && weekData.length > 0) {
          const total = weekData.length
          const completed = weekData.filter(i => i.completed).length
          const rate = Math.round((completed / total) * 100)

          // Strongest pool
          const pools = ['Relationship', 'Discovery', 'Community'] as const
          let strongestPool = 'Relationship'
          let strongestRate = 0
          for (const pool of pools) {
            const poolItems = weekData.filter(i => i.category === pool)
            if (poolItems.length > 0) {
              const poolRate = Math.round((poolItems.filter(i => i.completed).length / poolItems.length) * 100)
              if (poolRate > strongestRate) {
                strongestRate = poolRate
                strongestPool = pool
              }
            }
          }

          // Repeat connections: handles engaged 2+ times
          const handleCounts: Record<string, number> = {}
          for (const item of weekData.filter(i => i.completed)) {
            handleCounts[item.handle] = (handleCounts[item.handle] || 0) + 1
          }
          const repeatConnections = Object.entries(handleCounts)
            .filter(([, count]) => count >= 2)
            .map(([handle]) => handle)
            .slice(0, 5)

          setWeeklyPulse({ total, completed, rate, strongestPool, strongestRate, repeatConnections })
        }
      }
    } finally {
      setThumbEquityLoading(false)
    }
  }, [selectedDate])

  const toggleThumbEquityItem = async (id: number, completed: boolean) => {
    setThumbEquityItems(prev => prev.map(item =>
      item.id === id ? { ...item, completed } : item
    ))
    await supabase
      .from('thumb_equity_daily')
      .update({ completed, updated_at: new Date().toISOString() })
      .eq('id', id)
  }

  const generateCommentFromCaption = async (item: ThumbEquityItem) => {
    const caption = captionInputs[item.id]
    if (!caption?.trim()) return

    setGeneratingComment(prev => ({ ...prev, [item.id]: true }))
    try {
      const res = await fetch('/api/tasks/instagram-engagement/generate-comment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caption,
          handle: item.handle,
          niche: item.niche,
          category: item.category,
          accountName: item.account_name,
        }),
      })
      const data = await res.json()
      if (data.comment) {
        setGeneratedComments(prev => ({ ...prev, [item.id]: data.comment }))
      }
    } catch (e) {
      console.error('Failed to generate comment', e)
    } finally {
      setGeneratingComment(prev => ({ ...prev, [item.id]: false }))
    }
  }

  const handleScreenshotUpload = (e: React.ChangeEvent<HTMLInputElement>, itemId: number) => {
    const file = e.target.files?.[0]
    if (!file) return

    // Compress image client-side before storing (keeps payload under Vercel's 4.5MB limit)
    const img = new window.Image()
    const objectUrl = URL.createObjectURL(file)
    img.onload = () => {
      const canvas = document.createElement('canvas')
      // Scale down to max 1200px wide while keeping aspect ratio
      const maxW = 1200
      const scale = img.width > maxW ? maxW / img.width : 1
      canvas.width = img.width * scale
      canvas.height = img.height * scale
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      // Export as JPEG at 80% quality — plenty for Gemini Vision
      const compressed = canvas.toDataURL('image/jpeg', 0.8)
      const [header, base64] = compressed.split(',')
      URL.revokeObjectURL(objectUrl)
      setUploadedImages(prev => ({
        ...prev,
        [itemId]: { base64, mimeType: 'image/jpeg', preview: compressed }
      }))
    }
    img.src = objectUrl
    e.target.value = ''
  }

  const generateCommentFromImage = async (item: ThumbEquityItem) => {
    const imageData = uploadedImages[item.id]
    if (!imageData) return

    setGeneratingComment(prev => ({ ...prev, [item.id]: true }))
    setGeneratedComments(prev => { const n = {...prev}; delete n[item.id]; return n })
    try {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 25000) // 25s timeout
      const res = await fetch('/api/tasks/instagram-engagement/generate-comment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          imageBase64: imageData.base64,
          imageMimeType: imageData.mimeType,
          handle: item.handle,
          niche: item.niche,
          category: item.category,
          accountName: item.account_name,
        }),
      })
      clearTimeout(timeout)
      const data = await res.json()
      if (data.comment) {
        setGeneratedComments(prev => ({ ...prev, [item.id]: data.comment }))
      } else {
        setGeneratedComments(prev => ({ ...prev, [item.id]: '⚠️ Could not generate. Try again or paste caption instead.' }))
      }
    } catch (e: any) {
      const msg = e?.name === 'AbortError'
        ? '⚠️ Took too long. Try a smaller screenshot or paste caption instead.'
        : '⚠️ Something went wrong. Try again or paste caption instead.'
      setGeneratedComments(prev => ({ ...prev, [item.id]: msg }))
      console.error('Failed to generate comment from image', e)
    } finally {
      setGeneratingComment(prev => ({ ...prev, [item.id]: false }))
    }
  }

  useEffect(() => {
    fetchData()
    fetchDigestData()
    fetchSendOutsData()
    fetchDashboardSettings()
    fetchV21Data()
    fetchV22Data()
    
    // Set up real-time subscriptions
    const taskSubscription = supabase
      .channel('tasks-changes')
      .on('postgres_changes', 
        { event: '*', schema: 'public', table: TASKS_TABLE },
        (payload) => {
          console.log('Task change:', payload)
          fetchData(true) // Refresh with sync indicator
        }
      )
      .subscribe()

    const folderSubscription = supabase
      .channel('folders-changes')
      .on('postgres_changes',
        { event: '*', schema: 'public', table: FOLDERS_TABLE },
        (payload) => {
          console.log('Folder change:', payload)
          fetchData(true)
        }
      )
      .subscribe()

    const eventSubscription = supabase
      .channel('events-changes')
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'posts' },
        (payload) => {
          console.log('Event change:', payload)
          fetchData(true)
        }
      )
      .subscribe()

    // Backup periodic refresh every 30 seconds
    const intervalRefresh = setInterval(() => {
      fetchData(true)
    }, 30000)

    return () => {
      taskSubscription.unsubscribe()
      folderSubscription.unsubscribe()
      eventSubscription.unsubscribe()
      clearInterval(intervalRefresh)
    }
  }, [fetchData, fetchV21Data, fetchV22Data])

  // Fetch thumb equity data when tab is activated
  useEffect(() => {
    if (activeTab === 'thumb-equity') {
      fetchThumbEquity()
    }
    if (activeTab === 'nutrition') {
      fetchNutritionData()
    }
    if (activeTab === 'library' || activeTab === 'ideas') {
      fetchLibraryData()
    }
    // Re-lock Financial whenever you leave the tab
    if (activeTab !== 'financial') {
      setFinancialLocked(true)
    }
  }, [activeTab, fetchThumbEquity, fetchNutritionData, fetchLibraryData])

  const toggleComplete = async (task: Task) => {
    const updated = !task.completed
    const updateData = updated 
      ? { completed_at: new Date().toISOString(), status: 'completed' }
      : { completed_at: null, status: 'pending' }
    await supabase.from(TASKS_TABLE).update(updateData).eq('id', task.id)
    setTasks(prev => prev.map(t => t.id === task.id ? { ...t, completed: updated, completed_at: updateData.completed_at } : t))
  }

  const addTask = async (board: string, day: string) => {
    const title = prompt('Task title:')
    if (!title?.trim()) return
    
    const { weekStartDate } = getWeekDates(selectedWeek)
    
    const { data } = await supabase.from(TASKS_TABLE).insert({
      title: title.trim(),
      description: '',
      folder: 'PERSONAL',
      assignee: board,
      status: 'pending',
      priority: 'medium',
      week_start: weekStartDate,
      day_of_week: day
    }).select().single()
    
    if (data) {
      const mappedTask = {
        ...data,
        owner: data.assignee,
        completed: false,
        notes: data.description,
        day_of_week: data.day_of_week,
        week_start: data.week_start,
        board,
        sort_order: 0
      }
      setTasks(prev => [...prev, mappedTask])
    }
  }

  const addChecklistItem = async (type: 'daily-digest' | 'send-outs') => {
    const title = prompt('Item:')
    if (!title?.trim()) return
    const { data } = await supabase.from(TASKS_TABLE).insert({
      title: title.trim(),
      description: '',
      folder: type,
      assignee: 'jaclyn',
      status: 'pending',
      priority: 'none'
    }).select().single()
    if (data) {
      const mappedTask = {
        ...data,
        owner: data.assignee,
        completed: false,
        notes: data.description,
        day_of_week: 'monday',
        board: 'jaclyn',
        sort_order: 0
      }
      setTasks(prev => [...prev, mappedTask])
    }
  }

  const addEvent = async (selectedDate?: string, selectedFolder?: string) => {
    const title = prompt('Event title:')
    if (!title?.trim()) return
    
    const date = selectedDate || prompt('Date (YYYY-MM-DD):')
    if (!date?.trim()) return
    
    // Prevent creating new events on past days
    if (isPastDay(date)) {
      alert('Cannot create new events on past days. Past events remain editable.')
      return
    }
    
    const time = prompt('Time (optional, HH:MM):')
    
    // Show folder options if available
    let folder = selectedFolder || 'PERSONAL'
    if (folders.length > 0) {
      const folderOptions = folders.map(f => f.name).join(', ')
      const selectedFolderName = prompt(`Category (${folderOptions}):`, folder)
      if (selectedFolderName?.trim()) folder = selectedFolderName.trim()
    }
    
    const scheduledFor = time?.trim() 
      ? `${date}T${time}:00`
      : `${date}T12:00:00`
    
    const { data } = await supabase.from('posts').insert({
      title: title.trim(),
      content: '',
      folder: folder,
      platform: 'calendar',
      status: 'published',
      scheduled_for: scheduledFor
    }).select().single()
    
    if (data) {
      // Parse scheduled_for for start time
      const mappedDate = data.scheduled_for?.split('T')[0] || date
      const mappedTime = realEventTime(data.scheduled_for?.split('T')[1]?.substring(0, 5))
      
      const mappedEvent = {
        id: data.id,
        title: data.title,
        description: data.content || '', // Raw content as description
        folder: data.folder || 'PERSONAL', // Folder name for color coding
        date: mappedDate,
        time: mappedTime,
        endTime: undefined, // End time disabled for now
        created_at: data.created_at
      }
      setEvents(prev => [...prev, mappedEvent])
    }
  }

  const editEvent = (event: CalendarEvent) => {
    if (event.id <= -2000000000) { const it = schoolItemFromCal(event.id); if (it) setSchoolDetailId(it.id); return }
    if (event.id < 0) { setSportsDetail(sportsEvents.find(s => -Math.abs(s.id) === event.id) || null); return }
    setEditingEvent(event)
    setDebugInfo('') // Clear debug info when opening modal
  }

  const saveEvent = async (eventData: CalendarEvent) => {
    try {
      // TEMP DEBUG: Track execution path
      setDebugInfo('')
      
      const isRecurring = recurrenceType !== 'none'
      const debugPath = isRecurring ? 'SAVE PATH: recurring' : 'SAVE PATH: one-time'
      setDebugInfo(prev => prev + debugPath + '\n')
      console.log('🔍 DEBUG:', debugPath)
      
      // TEMP DEBUG: Check common validation blockers
      setDebugInfo(prev => prev + `STEP 1: Validation check\n`)
      setDebugInfo(prev => prev + `  - Date: ${eventData.date}\n`)
      setDebugInfo(prev => prev + `  - Time: ${eventData.time || 'none'}\n`)
      setDebugInfo(prev => prev + `  - Title: ${eventData.title}\n`)
      setDebugInfo(prev => prev + `  - RecurrenceType: ${recurrenceType}\n`)
      if (isRecurring && recurrenceType === 'weekly') {
        setDebugInfo(prev => prev + `  - WeeklyDays: ${weeklyDays.length} selected: ${weeklyDays.join(',')}\n`)
      }
      setDebugInfo(prev => prev + `  - RecurrenceEndType: ${recurrenceEndType}\n`)
      setDebugInfo(prev => prev + `  - RecurrenceEndDate: ${recurrenceEndDate}\n`)
      
      // Store start time in scheduled_for as normal timestamp
      setDebugInfo(prev => prev + `STEP 2: Building scheduledFor\n`)
      let scheduledFor = `${eventData.date}T12:00:00`
      if (eventData.time?.trim()) {
        scheduledFor = `${eventData.date}T${eventData.time}:00`
      }
      setDebugInfo(prev => prev + `  - ScheduledFor: ${scheduledFor}\n`)
      
      // Store description in content field (end time disabled for now)
      let contentField = eventData.description || ''
      
      let data, error
      
      if (eventData.id === 0) {
        setDebugInfo(prev => prev + `STEP 3: Creating new event\n`)
        
        // Create new event (with recurring fields for parent)
        // SINGLE SOURCE OF TRUTH: Use current state directly
        const repeatEnabled = recurrenceType !== 'none'
        const eventPayload = {
          title: eventData.title.trim(),
          content: contentField,
          folder: eventData.folder || 'PERSONAL',
          platform: 'calendar',
          status: 'published',
          scheduled_for: scheduledFor,
          recurrence_type: repeatEnabled ? recurrenceType : null,
          recurrence_interval: repeatEnabled ? 1 : null,
          recurrence_end_date: repeatEnabled && recurrenceEndType === 'date' ? recurrenceEndDate : null,
          recurrence_parent_id: null // This is the parent
        }
        
        setDebugInfo(prev => prev + `STEP 4: Payload built\n`)
        
        // State snapshot for debugging
        setDebugInfo(prev => prev + `STATE SNAPSHOT: repeatEnabled=${repeatEnabled} recurrenceType=${recurrenceType} weeklyDays=[${weeklyDays.join(',')}] endType=${recurrenceEndType} count=${recurrenceCount} until=${recurrenceEndDate}\n`)
        
        setDebugInfo(prev => prev + `ACTUAL PARENT PAYLOAD:\n${JSON.stringify(eventPayload, null, 2)}\n`)
        console.log('🔍 PARENT INSERT PAYLOAD:', JSON.stringify(eventPayload, null, 2))
        
        setDebugInfo(prev => prev + `STEP 5: Calling supabase insert\n`)
        const parentInsert = await supabase.from('posts')
          .insert(eventPayload)
          .select()
          .single()
        
        setDebugInfo(prev => prev + `STEP 6: Insert completed\n`)
        setDebugInfo(prev => prev + `PARENT INSERT RESULT:\n${JSON.stringify(parentInsert.data, null, 2)}\n`)
        if (parentInsert.error) {
          setDebugInfo(prev => prev + `PARENT INSERT ERROR: ${parentInsert.error.message}\n`)
        }
        console.log('🔍 PARENT INSERT DATA:', parentInsert.data)
        console.log('🔍 PARENT INSERT ERROR:', parentInsert.error)
        
        // Surface errors in modal immediately
        if (parentInsert.error) {
          setDebugInfo(prev => prev + `PARENT INSERT FAILED:\n${JSON.stringify(parentInsert.error, null, 2)}\n`)
          alert(`Parent event creation failed: ${parentInsert.error.message}`)
          return // Stop execution - do not attempt child generation
        }
        
        // Confirm parent data exists
        if (!parentInsert.data) {
          setDebugInfo(prev => prev + 'PARENT INSERT FAILED: No data returned\n')
          alert('Parent event creation failed: No data returned from database')
          return
        }
        
        setDebugInfo(prev => prev + `STEP 7: Parent created, ID: ${parentInsert.data.id}\n`)
        
        data = parentInsert.data
        error = parentInsert.error
        
        // If recurring event, generate child events
        if (!error && data && recurrenceType !== 'none') {
          setDebugInfo(prev => prev + `STEP 8: Generating child events\n`)
          
          const childEvents: any[] = []
          
          // TEMP DEBUG: Log recurrence parameters
          const selectedWeekdays = weeklyDays // Current weekday selection
          setDebugInfo(prev => prev + `  - selectedWeekdays: [${selectedWeekdays.join(', ')}] (${selectedWeekdays.length} selected)\n`)
          
          // Calculate end date for generation
          let endDate: Date
          if (recurrenceEndType === 'date' && recurrenceEndDate) {
            endDate = new Date(recurrenceEndDate + 'T23:59:59')
          } else {
            // Generate based on count
            endDate = new Date(eventData.date + 'T00:00:00')
            if (recurrenceType === 'weekly') {
              endDate.setDate(endDate.getDate() + (recurrenceCount * 7))
            } else if (recurrenceType === 'every4weeks') {
              endDate.setDate(endDate.getDate() + (recurrenceCount * 28))
            }
          }
          
          const startDate = new Date(eventData.date + 'T00:00:00')
          
          // TEMP DEBUG: Log date boundaries
          const startDateNY = startDate.toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
          const endDateNY = endDate.toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
          setDebugInfo(prev => prev + `  - startDateNY: ${startDateNY}\n`)
          setDebugInfo(prev => prev + `  - endDateNY: ${endDateNY}\n`)
          
          if (recurrenceType === 'weekly' && weeklyDays.length > 0) {
            // Generate weekly recurring events for selected days
            const dayMap = {
              'monday': 1, 'tuesday': 2, 'wednesday': 3, 'thursday': 4,
              'friday': 5, 'saturday': 6, 'sunday': 0
            }
            
            let currentWeekStart = new Date(startDate)
            currentWeekStart.setDate(currentWeekStart.getDate() - currentWeekStart.getDay() + 1) // Go to Monday of first week
            
            // TEMP DEBUG: Generation parameters
            setDebugInfo(prev => prev + `WEEKLY GENERATION:\n`)
            setDebugInfo(prev => prev + `  - requested count: ${recurrenceCount}\n`)
            setDebugInfo(prev => prev + `  - startDate: ${startDate.toISOString().split('T')[0]}\n`)
            
            let generatedCount = 0 // Track child events generated
            const firstOccurrenceDate = new Date(startDate).toISOString().split('T')[0]
            
            while (currentWeekStart <= endDate) {
              for (const day of weeklyDays) {
                const eventDate = new Date(currentWeekStart)
                eventDate.setDate(currentWeekStart.getDate() + dayMap[day as keyof typeof dayMap] - 1)
                
                const eventDateStr = eventDate.toISOString().split('T')[0]
                
                // Skip if before start date or after end date
                if (eventDate < startDate || eventDate > endDate) continue
                
                // CRITICAL FIX: Skip the parent event date (already created as parent)
                if (eventDateStr === firstOccurrenceDate) {
                  setDebugInfo(prev => prev + `  - skipping parent date: ${eventDateStr}\n`)
                  continue
                }
                
                // CRITICAL FIX: For count-based recurrence, limit child generation
                if (recurrenceEndType === 'count' && generatedCount >= (recurrenceCount - 1)) {
                  setDebugInfo(prev => prev + `  - reached count limit: ${recurrenceCount - 1} children\n`)
                  break
                }
                
                // Guarantee valid scheduled_for timestamp
                let timeStr = '12:00:00' // Default
                if (eventData.time?.trim() && eventData.time.trim() !== '') {
                  const cleanTime = eventData.time.trim()
                  timeStr = cleanTime.includes(':') ? `${cleanTime}:00` : `${cleanTime}:00:00`
                }
                const childScheduledFor = `${eventDateStr}T${timeStr}`
                
                childEvents.push({
                  title: eventData.title.trim(),
                  content: contentField,
                  folder: eventData.folder || 'PERSONAL',
                  platform: 'calendar',
                  status: 'published',
                  scheduled_for: childScheduledFor,
                  recurrence_type: recurrenceType,
                  recurrence_interval: 1,
                  recurrence_end_date: recurrenceEndType === 'date' ? recurrenceEndDate : null,
                  recurrence_parent_id: data.id
                })
                
                generatedCount++
                setDebugInfo(prev => prev + `  - generated child ${generatedCount}: ${eventDateStr}\n`)
              }
              
              // Break early if we've reached the count limit
              if (recurrenceEndType === 'count' && generatedCount >= (recurrenceCount - 1)) {
                break
              }
              
              currentWeekStart.setDate(currentWeekStart.getDate() + 7) // Next week
            }
            
            // TEMP DEBUG: Final results
            setDebugInfo(prev => prev + `GENERATION COMPLETE:\n`)
            setDebugInfo(prev => prev + `  - children generated: ${generatedCount}\n`)
            setDebugInfo(prev => prev + `  - first generated date: ${childEvents.length > 0 ? childEvents[0].scheduled_for.split('T')[0] : 'none'}\n`)
          } else if (recurrenceType === 'every4weeks') {
            // Generate every 4 weeks recurring events
            let currentDate = new Date(startDate)
            currentDate.setDate(currentDate.getDate() + 28) // Start from 4 weeks after parent
            
            while (currentDate <= endDate) {
              // Guarantee valid scheduled_for timestamp
              let timeStr = '12:00:00' // Default
              if (eventData.time?.trim() && eventData.time.trim() !== '') {
                const cleanTime = eventData.time.trim()
                timeStr = cleanTime.includes(':') ? `${cleanTime}:00` : `${cleanTime}:00:00`
              }
              const childScheduledFor = `${currentDate.toISOString().split('T')[0]}T${timeStr}`
              
              childEvents.push({
                title: eventData.title.trim(),
                content: contentField,
                folder: eventData.folder || 'PERSONAL',
                platform: 'calendar',
                status: 'published',
                scheduled_for: childScheduledFor,
                recurrence_type: recurrenceType,
                recurrence_interval: 1,
                recurrence_end_date: recurrenceEndType === 'date' ? recurrenceEndDate : null,
                recurrence_parent_id: data.id
              })
              
              currentDate.setDate(currentDate.getDate() + 28) // Add 4 weeks
            }
          }
          
          // TEMP DEBUG: Log occurrence results
          setDebugInfo(prev => prev + `  - occurrenceDates.length: ${childEvents.length}\n`)
          if (childEvents.length > 0) {
            const first5Dates = childEvents.slice(0, 5).map(event => event.scheduled_for)
            setDebugInfo(prev => prev + `  - first 5 dates: ${first5Dates.join(', ')}\n`)
            
            // Log first child payload example
            setDebugInfo(prev => prev + `STEP 9: Example child payload:\n`)
            const firstChild = childEvents[0]
            setDebugInfo(prev => prev + `  - title: "${firstChild.title}"\n`)
            setDebugInfo(prev => prev + `  - folder: "${firstChild.folder}"\n`)
            setDebugInfo(prev => prev + `  - platform: "${firstChild.platform}"\n`)
            setDebugInfo(prev => prev + `  - scheduled_for: "${firstChild.scheduled_for}"\n`)
            setDebugInfo(prev => prev + `  - recurrence_parent_id: ${firstChild.recurrence_parent_id}\n`)
          }
          
          // Insert all child events at once with proper error handling
          setDebugInfo(prev => prev + `CHILD PAYLOAD COUNT: ${childEvents.length} `)
          if (childEvents.length === 0) return;

          // Log full payload for debugging
          setDebugInfo(prev => prev + `FULL CHILD PAYLOADS:\n`)
          childEvents.forEach((child, i) => {
            setDebugInfo(prev => prev + `  [${i}] title:"${child.title}" platform:"${child.platform}" status:"${child.status}" scheduled_for:"${child.scheduled_for}"\n`)
          })

          // Hard guard: ensure no child has null/undefined scheduled_for
          const invalidChildren = childEvents.filter((child, i) => {
            if (!child.scheduled_for) {
              setDebugInfo(prev => prev + `CHILD BLOCKED: missing scheduled_for for index ${i} payload=${JSON.stringify(child)}\n`)
              return true
            }
            return false
          })
          if (invalidChildren.length > 0) {
            return // Do not insert - blocked children detected
          }

          const childInsert = await supabase
            .from('posts')
            .insert(childEvents)
            .select('id, scheduled_for, recurrence_parent_id');

          const insertedCount = childInsert.data?.length || 0
          const firstChildScheduledFor = childInsert.data?.[0]?.scheduled_for || 'none'
          setDebugInfo(prev => prev + `CHILD INSERTED: ${insertedCount} + first child scheduled_for: ${firstChildScheduledFor} `)

          if (childInsert.error) {
            setDebugInfo(prev => prev + `CHILD INSERT ERROR: ${childInsert.error.message} `)
            throw childInsert.error
          }

          // Refresh calendar data to show new child events
          await fetchData(true)
        }
        
      } else {
        // Update existing event (no recurring logic for updates yet)
        const result = await supabase.from('posts')
          .update({
            title: eventData.title.trim(),
            content: contentField,
            folder: eventData.folder || 'PERSONAL',
            scheduled_for: scheduledFor
          })
          .eq('id', eventData.id)
          .select()
          .single()
        
        data = result.data
        error = result.error
      }
      
      if (error) throw error
      
      if (data) {
        // Parse scheduled_for for start time
        const date = data.scheduled_for?.split('T')[0] || eventData.date
        const time = realEventTime(data.scheduled_for?.split('T')[1]?.substring(0, 5))
        
        const mappedEvent: CalendarEvent = {
          id: data.id,
          title: data.title,
          description: data.content || '', // Raw content as description
          folder: data.folder || 'PERSONAL',
          date,
          time,
          endTime: undefined, // End time disabled for now
          created_at: data.created_at,
          recurrence_type: data.recurrence_type,
          recurrence_interval: data.recurrence_interval,
          recurrence_end_date: data.recurrence_end_date,
          recurrence_parent_id: data.recurrence_parent_id
        }
        
        if (eventData.id === 0) {
          // Add new event to state - the child events will be fetched on next data refresh
          setEvents(prev => [...prev, mappedEvent])
        } else {
          // Update existing event in state
          setEvents(prev => prev.map(e => e.id === eventData.id ? mappedEvent : e))
        }
      }
      
      setEditingEvent(null)
      
      // Force refresh to show all created events
      fetchData(true)
      
      // Reset recurring form state AFTER successful save
      setRecurrenceType('none')
      setWeeklyDays([])
      setRecurrenceEndDate('')
      setRecurrenceCount(10)
      
    } catch (error) {
      console.error('Failed to save event:', error)
      
      // TEMP DEBUG: Surface runtime errors in modal
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      const errorStack = error instanceof Error ? error.stack : 'No stack trace'
      setDebugInfo(prev => prev + `\n❌ RUNTIME ERROR: ${errorMessage}\n${errorStack}\n`)
      
      alert('Failed to save event. Please try again.')
    }
  }

  const deleteEventById = async (eventId: number) => {
    if (!confirm('Delete this event?')) return
    
    try {
      const { error } = await supabase.from('posts').delete().eq('id', eventId)
      if (error) throw error
      
      setEvents(prev => prev.filter(e => e.id !== eventId))
      setEditingEvent(null)
    } catch (error) {
      console.error('Failed to delete event:', error)
      alert('Failed to delete event. Please try again.')
    }
  }

  // deleteEvent function removed - using deleteEventById instead

  const getWeeklyNotes = (author: string) => {
    return weeklyNotes
      .filter(note => note.author === author && note.week_start === weekStartDate)
      .slice(0, 4) // Show max 4 recent notes
  }

  const addWeeklyNote = async (author: string) => {
    const content = prompt('Add note:')
    if (!content?.trim()) return
    
    const { data } = await supabase.from('posts').insert({
      title: weekStartDate,
      content: content.trim(),
      folder: author,
      platform: 'weekly-notes',
      status: 'pending'
    }).select().single()
    
    if (data) {
      const mappedNote = {
        id: data.id,
        content: data.content || '',
        author: data.folder || '',
        week_start: data.title || '',
        created_at: data.created_at,
        seen: false
      }
      setWeeklyNotes(prev => [mappedNote, ...prev])
    }
  }

  const markNoteSeen = async (note: WeeklyNote) => {
    const newStatus = note.seen ? 'pending' : 'seen'
    await supabase.from('posts').update({ status: newStatus }).eq('id', note.id)
    setWeeklyNotes(prev => prev.map(n => n.id === note.id ? { ...n, seen: !n.seen } : n))
  }

  const deleteWeeklyNote = async (noteId: number) => {
    if (!confirm('Delete this note?')) return
    await supabase.from('posts').delete().eq('id', noteId)
    setWeeklyNotes(prev => prev.filter(n => n.id !== noteId))
  }

  // Mobile event move functions
  const moveEventToTomorrow = async (event: CalendarEvent) => {
    try {
      // Get original scheduled_for from DB
      const { data: originalEvent, error: fetchError } = await supabase
        .from('posts')
        .select('scheduled_for')
        .eq('id', event.id)
        .single()

      if (fetchError || !originalEvent) throw new Error('Failed to fetch original event')

      // Parse existing scheduled_for into Date object
      const original = new Date(originalEvent.scheduled_for)
      
      // Add one day using Date API
      const updated = new Date(original)
      updated.setDate(updated.getDate() + 1)
      
      // Save using toISOString() and format standardization
      const newScheduledFor = updated.toISOString().replace('Z', '+00:00')
      
      // Update debug info
      setDebugInfo(`Event ID: ${event.id}\nOld: ${originalEvent.scheduled_for}\nNew: ${newScheduledFor}`)
      
      // Update in Supabase with select to confirm update
      const updateResult = await supabase
        .from('posts')
        .update({ scheduled_for: newScheduledFor })
        .eq('id', event.id)
        .select('id, scheduled_for')
        .single()
      
      // Update debug info with results
      if (updateResult.error) {
        setDebugInfo(prev => `${prev}\nStatus: ERROR\nError: ${updateResult.error.message}`)
        throw updateResult.error
      } else {
        setDebugInfo(prev => `${prev}\nStatus: SUCCESS\nDB Result: ${updateResult.data?.scheduled_for || 'none'}`)
        
        // Update local editing event state immediately
        if (updateResult.data) {
          const newDate = updateResult.data.scheduled_for.split('T')[0]
          const newTime = realEventTime(updateResult.data.scheduled_for.split('T')[1]?.substring(0, 5))
          
          setEditingEvent((prev) => prev ? {
            ...prev,
            date: newDate,
            time: newTime || prev.time,
            // Keep all other fields the same
          } : null)
        }
      }

      // Force immediate re-fetch and UI update
      await fetchData(true)
    } catch (error) {
      console.error('Tomorrow button error:', error)
      setDebugInfo(prev => `${prev}\nFailed: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  const moveEventToNextWeek = async (event: CalendarEvent) => {
    try {
      // Get original scheduled_for from DB - same pattern as Tomorrow
      const { data: originalEvent, error: fetchError } = await supabase
        .from('posts')
        .select('scheduled_for')
        .eq('id', event.id)
        .single()

      if (fetchError || !originalEvent) throw new Error('Failed to fetch original event')

      // Parse existing scheduled_for into Date object
      const original = new Date(originalEvent.scheduled_for)
      
      // Add 7 days using Date API
      const updated = new Date(original)
      updated.setDate(updated.getDate() + 7)
      
      // Save using toISOString() and format standardization
      const newScheduledFor = updated.toISOString().replace('Z', '+00:00')
      
      // Update in Supabase - exact same pattern as Tomorrow
      const updateResult = await supabase
        .from('posts')
        .update({ scheduled_for: newScheduledFor })
        .eq('id', event.id)
        .select('id, scheduled_for')
        .single()

      if (updateResult.error) throw updateResult.error
      
      // Update local editing event state immediately
      if (updateResult.data) {
        const newDate = updateResult.data.scheduled_for.split('T')[0]
        const newTime = realEventTime(updateResult.data.scheduled_for.split('T')[1]?.substring(0, 5))
        
        setEditingEvent((prev) => prev ? {
          ...prev,
          date: newDate,
          time: newTime || prev.time,
        } : null)
      }

      // Force immediate re-fetch and UI update
      await fetchData(true)
    } catch (error) {
      console.error('Next Week button error:', error)
      alert(`Next Week failed: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  const openDatePicker = (event: CalendarEvent) => {
    const newDate = prompt('Enter new date (YYYY-MM-DD):', event.date)
    if (newDate && newDate.match(/^\d{4}-\d{2}-\d{2}$/)) {
      moveEventToDate(event, newDate)
    }
  }

  const duplicateEvent = async (event: CalendarEvent, type: 'next-week' | 'pick-date') => {
    try {
      let targetDate: string
      
      if (type === 'next-week') {
        // Add 7 days to current event date
        const currentDate = new Date(event.date + 'T12:00:00')
        currentDate.setDate(currentDate.getDate() + 7)
        targetDate = currentDate.toISOString().split('T')[0]
      } else {
        // Pick date
        const newDate = prompt('Enter new date (YYYY-MM-DD):', event.date)
        if (!newDate || !newDate.match(/^\d{4}-\d{2}-\d{2}$/)) {
          return
        }
        targetDate = newDate
      }
      
      // Block duplicating to past dates
      const currentNYDate = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
      if (targetDate < currentNYDate) {
        alert('Cannot create events on past dates.')
        return
      }
      
      // Build scheduled_for timestamp with same time as original
      let scheduledFor = `${targetDate}T12:00:00`
      if (event.time?.trim()) {
        scheduledFor = `${targetDate}T${event.time}:00`
      }
      
      // Create new event
      const { data, error } = await supabase.from('posts').insert({
        title: event.title,
        content: event.description || '',
        folder: event.folder || 'PERSONAL',
        platform: 'calendar',
        status: 'published',
        scheduled_for: scheduledFor
        // Note: recurrence fields are left NULL (ignored as per requirements)
      }).select().single()
      
      if (error) throw error
      
      if (data) {
        // Parse scheduled_for for display
        const newDate = data.scheduled_for?.split('T')[0] || targetDate
        const newTime = realEventTime(data.scheduled_for?.split('T')[1]?.substring(0, 5))
        
        const newEvent: CalendarEvent = {
          id: data.id,
          title: data.title,
          description: data.content || '',
          folder: data.folder || 'PERSONAL',
          date: newDate,
          time: newTime,
          endTime: undefined,
          created_at: data.created_at
        }
        
        // Add to state and refresh
        setEvents(prev => [...prev, newEvent])
        
        // Open the new event in the modal
        setEditingEvent(newEvent)
        
        // Refresh data to ensure consistency
        fetchData(true)
      }
      
    } catch (error) {
      console.error('Failed to duplicate event:', error)
      alert('Failed to duplicate event. Please try again.')
    }
  }

  const moveEventToDate = async (event: CalendarEvent, targetDateStr: string) => {
    // Block moving to past dates (using NY timezone)
    const currentNYDate = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
    if (targetDateStr < currentNYDate) {
      alert('Cannot move events to past dates.')
      return
    }

    // If same date, do nothing
    if (event.date === targetDateStr) {
      return
    }

    try {
      // Find the original event in DB to get exact scheduled_for timestamp
      const { data: originalEvent, error: fetchError } = await supabase
        .from('posts')
        .select('scheduled_for')
        .eq('id', event.id)
        .single()

      if (fetchError || !originalEvent) throw new Error('Failed to fetch original event')

      // Parse original UTC timestamp
      const originalUtc = new Date(originalEvent.scheduled_for)
      
      // Convert to NY time to extract local time components
      const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/New_York',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      })
      
      const nyTimeString = formatter.format(originalUtc) // "YYYY-MM-DD, HH:mm"
      const [, timeOnly] = nyTimeString.split(', ') // Extract "HH:mm"
      
      // Create new date with target date + same NY local time
      const [hours, minutes] = timeOnly.split(':').map(Number)
      const targetDateObj = new Date(targetDateStr + 'T00:00:00Z')
      targetDateObj.setUTCHours(hours + 5, minutes, 0, 0) // Add 5 hours to convert NY to UTC (EST)
      
      // Account for DST if needed
      const isDst = (date: Date) => {
        const jan = new Date(date.getFullYear(), 0, 1).getTimezoneOffset()
        const jul = new Date(date.getFullYear(), 6, 1).getTimezoneOffset()
        return Math.max(jan, jul) !== date.getTimezoneOffset()
      }
      
      const targetIsDst = isDst(new Date(targetDateStr))
      if (targetIsDst) {
        targetDateObj.setUTCHours(targetDateObj.getUTCHours() - 1) // Subtract 1 hour for EDT
      }

      const utcIsoString = targetDateObj.toISOString().replace('Z', '+00:00')

      // Update only scheduled_for in Supabase
      const { error } = await supabase
        .from('posts')
        .update({ 
          scheduled_for: utcIsoString
        })
        .eq('id', event.id)

      if (error) throw error

      // Update events in state
      setEvents(prev => prev.map(e => 
        e.id === event.id 
          ? { 
              ...e, 
              date: targetDateStr,
              time: timeOnly
            }
          : e
      ))

      // Update the editing event if it's the same event
      if (editingEvent && editingEvent.id === event.id) {
        setEditingEvent(prev => prev ? { ...prev, date: targetDateStr, time: timeOnly } : null)
      }

    } catch (error) {
      console.error('Failed to move event:', error)
      alert('Failed to move event. Please try again.')
    }
  }

  // Drag & Drop functionality for calendar events
  const [draggedEvent, setDraggedEvent] = useState<CalendarEvent | null>(null)

  const handleDragStart = (e: React.DragEvent, event: CalendarEvent) => {
    if (event.id < 0) { e.preventDefault(); return }
    setDraggedEvent(event)
    e.dataTransfer.effectAllowed = 'move'
  }

  const handleDragOver = (e: React.DragEvent) => {
    if (draggedEvent) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
    }
  }

  const handleDrop = async (e: React.DragEvent, targetDate: Date) => {
    e.preventDefault()
    if (!draggedEvent) return

    const targetDateStr = targetDate.toISOString().split('T')[0]
    
    // Block dropping into past days
    if (isPastDay(targetDateStr)) {
      alert('Cannot reschedule events to past dates.')
      setDraggedEvent(null)
      return
    }

    // If dropping on the same date, do nothing
    if (draggedEvent.date === targetDateStr) {
      setDraggedEvent(null)
      return
    }

    try {
      // Find the original event in the DB to get the exact scheduled_for timestamp
      const { data: originalEvent, error: fetchError } = await supabase
        .from('posts')
        .select('scheduled_for')
        .eq('id', draggedEvent.id)
        .single()

      if (fetchError || !originalEvent) throw new Error('Failed to fetch original event')

      // Parse original UTC timestamp
      const originalUtc = new Date(originalEvent.scheduled_for)
      
      // Convert to NY time to extract local time components
      const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/New_York',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      })
      
      const nyTimeString = formatter.format(originalUtc) // "YYYY-MM-DD, HH:mm"
      const [, timeOnly] = nyTimeString.split(', ') // Extract "HH:mm"
      
      // Create new date with target date + same NY local time
      const newDateTimeInNY = `${targetDateStr}, ${timeOnly}`
      
      // Parse back to Date object in NY timezone
      const newUtc = new Date(`${targetDateStr}T${timeOnly}:00-05:00`) // EST assumption, will adjust for DST
      
      // Let's use a more direct approach - build the new UTC timestamp
      const [hours, minutes] = timeOnly.split(':').map(Number)
      const targetDateObj = new Date(targetDateStr + 'T00:00:00Z')
      targetDateObj.setUTCHours(hours + 5, minutes, 0, 0) // Add 5 hours to convert NY to UTC (EST)
      
      // Account for DST if needed - check if the original date was in DST
      const isDst = (date: Date) => {
        const jan = new Date(date.getFullYear(), 0, 1).getTimezoneOffset()
        const jul = new Date(date.getFullYear(), 6, 1).getTimezoneOffset()
        return Math.max(jan, jul) !== date.getTimezoneOffset()
      }
      
      const targetIsDst = isDst(new Date(targetDateStr))
      if (targetIsDst) {
        targetDateObj.setUTCHours(targetDateObj.getUTCHours() - 1) // Subtract 1 hour for EDT
      }

      const utcIsoString = targetDateObj.toISOString().replace('Z', '+00:00')

      // Update only scheduled_for in Supabase
      const { error } = await supabase
        .from('posts')
        .update({ 
          scheduled_for: utcIsoString
        })
        .eq('id', draggedEvent.id)

      if (error) throw error

      // Update events in state
      setEvents(prev => prev.map(e => 
        e.id === draggedEvent.id 
          ? { 
              ...e, 
              date: targetDateStr,
              time: timeOnly
            }
          : e
      ))

    } catch (error) {
      console.error('Failed to move event:', error)
      alert('Failed to move event. Please try again.')
    }

    setDraggedEvent(null)
  }

  const formatNoteTime = (timestamp: string) => {
    const date = new Date(timestamp)
    return date.toLocaleString('en-US', { 
      timeZone: 'America/New_York',
      month: 'short', 
      day: 'numeric', 
      hour: 'numeric', 
      minute: '2-digit',
      hour12: true 
    })
  }

  const saveTask = async (task: Task) => {
    const { id, created_at, owner, completed, notes, board, sort_order, ...updates } = task
    // Map dashboard fields back to database schema
    const dbUpdates = {
      ...updates,
      assignee: owner,
      description: notes,
      completed_at: completed ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
      day_of_week: task.day_of_week, // Persist day_of_week
      week_start: task.week_start     // Persist week_start
    }
    await supabase.from(TASKS_TABLE).update(dbUpdates).eq('id', id)
    setTasks(prev => prev.map(t => t.id === id ? task : t))
    setEditingTask(null)
  }

  const deleteTask = async (id: number) => {
    if (!confirm('Delete this task?')) return
    await supabase.from(TASKS_TABLE).delete().eq('id', id)
    setTasks(prev => prev.filter(t => t.id !== id))
    setEditingTask(null)
  }

  const boardTasks = (board: string, day: string) => {
    let t = tasks.filter(t => t.board === board && t.day_of_week === day)
    if (hideCompleted[board]) t = t.filter(t => !t.completed)
    // Sort by sort_order ASC, fallback to created_at ASC
    const sorted = t.sort((a, b) => {
      if (a.sort_order !== null && a.sort_order !== undefined && 
          b.sort_order !== null && b.sort_order !== undefined) {
        return a.sort_order - b.sort_order
      }
      if ((a.sort_order !== null && a.sort_order !== undefined) && 
          (b.sort_order === null || b.sort_order === undefined)) return -1
      if ((a.sort_order === null || a.sort_order === undefined) && 
          (b.sort_order !== null && b.sort_order !== undefined)) return 1
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    })
    
    console.log(`📋 SORTED TASKS for ${board}-${day}:`, sorted.map(t => ({ 
      id: t.id, 
      title: t.title, 
      sort_order: t.sort_order 
    })))
    
    return sorted
  }

  // Grocery List functions
  const getGroceryItemsByStore = (store: 'costco' | 'publix' | 'random') => {
    let items = groceryItems.filter(item => item.store === store)
    if (hideCheckedGrocery) {
      items = items.filter(item => !item.checked)
    }
    return items.sort((a, b) => a.sort_order - b.sort_order)
  }

  const addGroceryItem = async (store: 'costco' | 'publix' | 'random', text: string) => {
    if (!text.trim()) return
    
    const maxSortOrder = Math.max(...groceryItems.filter(item => item.store === store).map(item => item.sort_order), 0)
    
    const { data, error } = await supabase.from('grocery_items').insert({
      store,
      text: text.trim(),
      sort_order: maxSortOrder + 1,
      checked: false
    }).select().single()
    
    if (error) {
      console.error('Failed to add grocery item:', error)
      return
    }
    
    if (data) {
      setGroceryItems(prev => [...prev, data])
    }
  }

  const toggleGroceryItemChecked = async (id: number, checked: boolean) => {
    const { error } = await supabase.from('grocery_items').update({ checked }).eq('id', id)
    if (error) {
      console.error('Failed to toggle grocery item:', error)
      return
    }
    setGroceryItems(prev => prev.map(item => item.id === id ? { ...item, checked } : item))
  }

  const deleteGroceryItem = async (id: number) => {
    if (!confirm('Delete this item?')) return
    const { error } = await supabase.from('grocery_items').delete().eq('id', id)
    if (error) {
      console.error('Failed to delete grocery item:', error)
      return
    }
    setGroceryItems(prev => prev.filter(item => item.id !== id))
  }

  const updateGroceryItemStore = async (id: number, newStore: 'costco' | 'publix' | 'random') => {
    const maxSortOrder = Math.max(...groceryItems.filter(item => item.store === newStore).map(item => item.sort_order), 0)
    
    const { error } = await supabase.from('grocery_items')
      .update({ 
        store: newStore,
        sort_order: maxSortOrder + 1
      })
      .eq('id', id)
    
    if (error) {
      console.error('Failed to update grocery item store:', error)
      return
    }
    
    setGroceryItems(prev => prev.map(item => 
      item.id === id 
        ? { ...item, store: newStore, sort_order: maxSortOrder + 1 }
        : item
    ))
  }

  const updateGroceryItemOrder = async (draggedId: number, targetId: number, store: 'costco' | 'publix' | 'random') => {
    const storeItems = groceryItems.filter(item => item.store === store).sort((a, b) => a.sort_order - b.sort_order)
    const draggedIndex = storeItems.findIndex(item => item.id === draggedId)
    const targetIndex = storeItems.findIndex(item => item.id === targetId)
    
    if (draggedIndex === -1 || targetIndex === -1) return
    
    // Reorder the items array
    const reorderedItems = [...storeItems]
    const [draggedItem] = reorderedItems.splice(draggedIndex, 1)
    reorderedItems.splice(targetIndex, 0, draggedItem)
    
    // Update sort_order for all items in this store
    const updates = reorderedItems.map((item, index) => ({
      id: item.id,
      sort_order: index + 1
    }))
    
    try {
      // Update all items in batch
      for (const update of updates) {
        await supabase.from('grocery_items')
          .update({ sort_order: update.sort_order })
          .eq('id', update.id)
      }
      
      // Update local state
      setGroceryItems(prev => prev.map(item => {
        const update = updates.find(u => u.id === item.id)
        return update ? { ...item, sort_order: update.sort_order } : item
      }))
      
    } catch (error) {
      console.error('Failed to update grocery item order:', error)
    }
  }

  const toggleHideCheckedGrocery = () => {
    const newValue = !hideCheckedGrocery
    setHideCheckedGrocery(newValue)
    localStorage.setItem('hideCheckedGrocery', newValue.toString())
  }

  // Drag & Drop handlers for weekly tasks
  const handleTaskPointerDown = (e: React.PointerEvent, task: Task) => {
    const element = e.currentTarget as HTMLElement
    element.setPointerCapture(e.pointerId)
    setDraggedTask(task)
    setDraggedElement(element)
    element.style.opacity = '0.5'
    element.style.cursor = 'grabbing'
    element.style.pointerEvents = 'none' // Allow elementFromPoint to see through
  }

  const handleTaskPointerMove = (e: React.PointerEvent) => {
    if (!draggedTask) return
    e.preventDefault()
  }

  const handleTaskPointerUp = (e: React.PointerEvent) => {
    if (!draggedTask || !draggedElement) return
    
    draggedElement.style.opacity = '1'
    draggedElement.style.cursor = 'grab'
    draggedElement.style.pointerEvents = 'auto' // Restore pointer events
    
    // Find drop target using pointer coordinates
    const dropEl = document.elementFromPoint(e.clientX, e.clientY)
    console.log('Drop element:', dropEl) // Debug logging
    
    const dropContainer = dropEl?.closest('[data-drop-day]')
    const targetTaskElement = dropEl?.closest('[data-task-id]')
    
    console.log('Drop container:', dropContainer) // Debug logging
    console.log('Target task element:', targetTaskElement) // Debug logging
    
    if (dropContainer) {
      const newDay = dropContainer.getAttribute('data-drop-day')
      const sourceDay = draggedTask.day_of_week
      
      const targetTaskId = targetTaskElement ? parseInt(targetTaskElement.getAttribute('data-task-id') || '0') : 0
      
      if (newDay && newDay !== sourceDay) {
        // Cross-day move (existing behavior)
        updateTaskDay(draggedTask, newDay)
      } else if (newDay === sourceDay && targetTaskElement) {
        // Same-day reordering
        const targetTaskDay = targetTaskElement.getAttribute('data-day')
        
        console.log('Reorder check:', { sourceDay, targetTaskDay, targetTaskId, draggedId: draggedTask.id }) // Debug logging
        
        if (targetTaskDay === sourceDay && targetTaskId !== draggedTask.id) {
          const targetTask = tasks.find(t => t.id === targetTaskId)
          if (targetTask) {
            console.log('Triggering reorder') // Debug logging
            updateTaskOrder(draggedTask, targetTask)
          }
        }
      }
    } else {
    }
    
    setDraggedTask(null)
    setDraggedElement(null)
  }

  const updateTaskDay = async (task: Task, newDay: string) => {
    try {
      const { error } = await supabase
        .from(TASKS_TABLE)
        .update({ day_of_week: newDay })
        .eq('id', task.id)
      
      if (error) throw error
      
      // Update local state
      setTasks(prev => prev.map(t => 
        t.id === task.id ? { ...t, day_of_week: newDay } : t
      ))
    } catch (error) {
      console.error('Failed to update task day:', error)
    }
  }

  const updateTaskOrder = async (draggedTask: Task, targetTask: Task) => {
    try {
      // Get all tasks for the same day, board, and week
      const dayTasks = tasks.filter(t => 
        t.board === draggedTask.board && 
        t.day_of_week === draggedTask.day_of_week && 
        t.week_start === draggedTask.week_start
      ).sort((a, b) => {
        if (a.sort_order !== null && a.sort_order !== undefined && 
            b.sort_order !== null && b.sort_order !== undefined) {
          return a.sort_order - b.sort_order
        }
        if ((a.sort_order !== null && a.sort_order !== undefined) && 
            (b.sort_order === null || b.sort_order === undefined)) return -1
        if ((a.sort_order === null || a.sort_order === undefined) && 
            (b.sort_order !== null && b.sort_order !== undefined)) return 1
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      })

      // Remove dragged task and find target position
      const filteredTasks = dayTasks.filter(t => t.id !== draggedTask.id)
      const targetIndex = filteredTasks.findIndex(t => t.id === targetTask.id)
      
      // Insert dragged task at target position
      const reorderedTasks = [...filteredTasks]
      reorderedTasks.splice(targetIndex, 0, draggedTask)

      // Update sort_order for all tasks in this day (renumber 1, 2, 3...)
      const updates = reorderedTasks.map((task, index) => ({
        id: task.id,
        title: task.title, // For logging
        sort_order: index + 1
      }))

      console.log('🔄 REORDER PAYLOAD:', updates)

      // Update database in batch
      for (const update of updates) {
        const { error } = await supabase.from(TASKS_TABLE)
          .update({ sort_order: update.sort_order })
          .eq('id', update.id)
        
        if (error) {
          console.error(`❌ UPDATE FAILED for task ${update.id}:`, error)
        } else {
          console.log(`✅ UPDATED task ${update.id} (${update.title}) to sort_order ${update.sort_order}`)
        }
      }

      // Update local state
      setTasks(prev => prev.map(task => {
        const update = updates.find(u => u.id === task.id)
        return update ? { ...task, sort_order: update.sort_order } : task
      }))

      // Force re-fetch to confirm database persistence
      console.log('🔄 CALLING fetchData(true) to verify persistence')
      await fetchData(true)

    } catch (error) {
      console.error('Failed to update task order:', error)
    }
  }

  // Grocery List Drag & Drop handlers
  const handleGroceryPointerDown = (e: React.PointerEvent, item: GroceryItem) => {
    const element = e.currentTarget as HTMLElement
    element.setPointerCapture(e.pointerId)
    setDraggedGroceryItem(item)
    setDraggedGroceryElement(element)
    element.style.opacity = '0.5'
    element.style.cursor = 'grabbing'
  }

  const handleGroceryPointerMove = (e: React.PointerEvent) => {
    if (!draggedGroceryItem) return
    e.preventDefault()
  }

  const handleGroceryPointerUp = (e: React.PointerEvent) => {
    if (!draggedGroceryItem || !draggedGroceryElement) return
    
    draggedGroceryElement.style.opacity = '1'
    draggedGroceryElement.style.cursor = 'grab'
    
    // Find drop target
    const elementBelow = document.elementFromPoint(e.clientX, e.clientY)
    const dropContainer = elementBelow?.closest('[data-grocery-drop-store]')
    
    if (dropContainer) {
      const newStore = dropContainer.getAttribute('data-grocery-drop-store') as 'costco' | 'publix' | 'random'
      if (newStore && newStore !== draggedGroceryItem.store) {
        // Moving to different store
        updateGroceryItemStore(draggedGroceryItem.id, newStore)
      } else if (newStore === draggedGroceryItem.store) {
        // Reordering within same store - find target position
        const targetItem = elementBelow?.closest('[data-grocery-item-id]')
        if (targetItem) {
          const targetId = parseInt(targetItem.getAttribute('data-grocery-item-id') || '0')
          if (targetId !== draggedGroceryItem.id) {
            updateGroceryItemOrder(draggedGroceryItem.id, targetId, newStore)
          }
        }
      }
    }
    
    setDraggedGroceryItem(null)
    setDraggedGroceryElement(null)
  }

  const toggleCollapse = (key: string) =>
    setCollapsed(prev => ({ ...prev, [key]: !prev[key] }))

  const toggleHideCompleted = (board: 'jaclyn' | 'river') => {
    const newValue = !hideCompleted[board]
    setHideCompleted(prev => ({ ...prev, [board]: newValue }))
    localStorage.setItem(`hideCompleted_${board}`, newValue.toString())
  }

  const { dates: weekDates, weekRange, weekStartDate } = getWeekDates(selectedWeek)

  const getThisWeekEvents = () => {
    const weekStartNY = weekDates[0].toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) // YYYY-MM-DD
    const weekEndNY = weekDates[6].toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) // YYYY-MM-DD
    
    return events
      .filter(event => {
        // Convert event's scheduled_for to NY date key and filter by week range
        const eventNYDate = toNYDateKey(event.date + 'T12:00:00') // Use consistent format for date conversion
        return eventNYDate >= weekStartNY && eventNYDate <= weekEndNY
      })
      .sort((a, b) => {
        // Sort by NY date keys
        const dateA = toNYDateKey(a.date + 'T12:00:00')
        const dateB = toNYDateKey(b.date + 'T12:00:00')
        return dateA.localeCompare(dateB)
      })
  }

  // ---------- Sports app events ----------
  function loadStudy() {
    fetch('/api/study', { cache: 'no-store' }).then(r => r.json()).then(d => { if (d && Array.isArray(d.learners)) setFfData({ learners: d.learners, packs: d.packs || [], ready: !!d.ready }) }).catch(() => {})
  }
  function ffCopy(text: string, which: string) {
    const done = () => { setFfCopied(which); setTimeout(() => setFfCopied(''), 2000) }
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done).catch(() => { window.prompt('Copy this:', text) })
    else window.prompt('Copy this:', text)
  }
  async function ffPost() {
    setFfErrors([]); setFfPosted('')
    const f = ffForm
    const r = parsePack(f.pasted)
    const facts = r.pack ? r.pack.lessons.reduce((n, l) => n + l.facts.length, 0) : 0
    if (!r.pack || r.errors.length || !facts || !r.pack.questions.length) { setFfErrors(r.errors.length ? r.errors : ['The guide had no facts or questions.']); return }
    setFfSaving(true)
    const plan = buildImport(r.pack, f.subject, f.test_date, ffLocalISO(), { skipLearn: false, replacePackId: null })
    const res = await fetch('/api/study', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ learner_id: f.learner_id, payload: plan.payload }) })
    const d = await res.json().catch(() => ({}))
    setFfSaving(false)
    if (!res.ok) { setFfErrors([d.error || 'Could not post.']); return }
    const who = ffData.learners.find(l => l.id === f.learner_id)?.name || ''
    setFfPosted(`Posted for ${who}.`)
    setFfForm(prev => ({ ...prev, test_date: '', pasted: '' }))
    loadStudy()
  }
  async function ffDelete(p: FFPack) {
    if (!confirm(`Delete "${p.title}" from Fast Forward? His tries on it will be deleted too.`)) return
    const res = await fetch(`/api/study?id=${encodeURIComponent(p.id)}`, { method: 'DELETE' })
    if (!res.ok) { alert('Could not delete, please try again.'); return }
    loadStudy()
  }
  function renderStudyGuides() {
    const today = ffLocalISO()
    const f = ffForm
    const learner = ffData.learners.find(l => l.id === f.learner_id)
    const ready = !!learner && !!f.test_date && f.test_date > today
    const prompt = ready ? buildStudyPromptV2({ name: learner!.name, grade: learner!.grade || 5, subject: f.subject, testDate: f.test_date }) : ''
    const kidColor = (name: string) => getFolderColor((name || '').toUpperCase())
    const nameOf = (id: string) => ffData.learners.find(l => l.id === id)?.name || ''
    const inp = 'w-full min-w-0 text-sm border border-[#dcd6f5] rounded-lg px-2.5 py-1.5 bg-white text-[#3d2c2c] outline-none focus:border-[#6D28D9]'
    const step = 'text-[13px] font-semibold text-[#3d2c2c]'
    return (
      <div id="study-guides" className="bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0] scroll-mt-4">
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-xs uppercase tracking-[0.2em] font-semibold text-[#7a5c5c]">Study guides</div>
          <button onClick={() => { setFfOpen(v => !v); setFfPosted(''); setFfErrors([]) }} className="text-[11px] px-2.5 py-0.5 rounded-full bg-white border border-[#dcd6f5] text-[#6D28D9] hover:bg-[#f6f3ff] whitespace-nowrap">{ffOpen ? 'Close' : '+ Add a study guide'}</button>
        </div>
        {!ffData.ready && <p className="text-sm text-[#b8958a] italic mt-2">Connecting to Fast Forward...</p>}
        {ffData.ready && ffData.packs.length === 0 && !ffOpen && <p className="text-sm text-[#b8958a] italic mt-2">No upcoming tests.</p>}
        {ffData.packs.length > 0 && (
          <div className="mt-2 divide-y divide-[#f5e6e0]">
            {ffData.packs.map(p => (
              <div key={p.id} className="flex items-center gap-2 py-1.5">
                <span className="text-[11px] px-2 py-0.5 rounded-lg font-semibold bg-[#F0E6FF] text-[#6D28D9] shrink-0">{riverDayLabel(p.test_date)}</span>
                <span className="text-xs font-semibold shrink-0" style={{ color: kidColor(nameOf(p.learner_id)) }}>{nameOf(p.learner_id)}</span>
                <span className="text-sm text-[#3d2c2c] flex-1 min-w-0 break-words">{p.title}</span>
                <button onClick={() => ffDelete(p)} title="Delete" className="text-sm text-[#c9aea5] hover:text-[#B42318] shrink-0">✕</button>
              </div>
            ))}
          </div>
        )}
        {ffPosted && <p className="mt-2 rounded-xl bg-[#e7f0ea] px-3 py-2 text-sm font-semibold text-[#15803D]">{ffPosted}</p>}
        {ffOpen && (
          <div className="mt-3 rounded-xl bg-[#f6f3ff] border border-[#dcd6f5] p-3 space-y-3">
            <div>
              <div className={step}>1. Who, subject and test date</div>
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {ffData.learners.map(l => {
                  const c = kidColor(l.name), on = f.learner_id === l.id
                  return <button key={l.id} onClick={() => { setFfForm(prev => ({ ...prev, learner_id: l.id })); setFfPosted('') }} className="text-xs px-3 py-1 rounded-full border font-medium" style={on ? { backgroundColor: c, borderColor: c, color: '#fff' } : { borderColor: c, color: c, backgroundColor: '#fff' }}>{l.name}</button>
                })}
              </div>
              <div className="grid grid-cols-2 gap-2 mt-2">
                <select value={f.subject} onChange={e => setFfForm(prev => ({ ...prev, subject: e.target.value }))} className={inp}>
                  {FF_SUBJECTS.map(x => <option key={x}>{x}</option>)}
                </select>
                <input type="date" min={ffLocalISO(new Date(Date.now() + 86400000))} value={f.test_date} onChange={e => { setFfForm(prev => ({ ...prev, test_date: e.target.value })); setFfPosted('') }} className={inp} />
              </div>
              {f.test_date && f.test_date <= today && <p className="text-xs text-[#C2410C] mt-1">Pick a date after today.</p>}
            </div>
            <div className={ready ? '' : 'opacity-50'}>
              <div className={step}>2. Copy the prompt into ChatGPT with photos of the study guide</div>
              <div className="flex flex-wrap gap-2 mt-1.5">
                <button disabled={!ready} onClick={() => ffCopy(prompt, 'prompt')} className="text-xs px-3 py-1.5 rounded-lg bg-[#6D28D9] text-white font-medium hover:bg-[#5B21B6] disabled:opacity-60">{ffCopied === 'prompt' ? 'Copied' : 'Copy prompt'}</button>
                <a href={CHATGPT_URL} target="_blank" rel="noopener noreferrer" className="text-xs px-3 py-1.5 rounded-lg bg-white border border-[#dcd6f5] text-[#6D28D9]">Open ChatGPT</a>
              </div>
            </div>
            <div className={ready ? '' : 'opacity-50'}>
              <div className={step}>3. Paste the answer and post</div>
              <textarea disabled={!ready} value={f.pasted} onChange={e => { setFfForm(prev => ({ ...prev, pasted: e.target.value })); setFfPosted('') }} placeholder="Paste the whole code block here" className={`${inp} mt-1.5 min-h-28 font-mono text-xs`} />
              <button disabled={!ready || !f.pasted.trim() || ffSaving} onClick={ffPost} className="w-full mt-2 text-sm py-2 rounded-xl bg-[#6D28D9] text-white font-medium hover:bg-[#5B21B6] disabled:opacity-50">{ffSaving ? 'Posting...' : 'Post'}</button>
            </div>
            {ffErrors.length > 0 && (
              <div className="rounded-xl border border-[#ecd3b0] bg-[#fbf3e7] p-3 text-sm text-[#75551e]">
                <p className="font-semibold">That didn't post.</p>
                <p className="mt-1">Copy ChatGPT's whole answer again and paste it here. If it still won't post, copy this note into the same ChatGPT chat.</p>
                <button onClick={() => ffCopy(fixItMessage(ffErrors), 'fix')} className="mt-2 text-xs px-3 py-1.5 rounded-lg bg-white border border-[#ecd3b0]">{ffCopied === 'fix' ? 'Copied' : 'Copy note for ChatGPT'}</button>
              </div>
            )}
          </div>
        )}
      </div>
    )
  }
  function loadSports() {
    const d = new Date(); d.setDate(d.getDate() - 60); const from = d.toISOString().split('T')[0]
    const e = new Date(); e.setDate(e.getDate() + 240); const to = e.toISOString().split('T')[0]
    fetch(`/api/sports?from=${from}&to=${to}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : { events: [] }).then(d => setSportsEvents(d.events || [])).catch(() => {})
    fetch('/api/sports/changes', { cache: 'no-store' }).then(r => r.ok ? r.json() : { changes: [] }).then(d => setSportsChanges(d.changes || [])).catch(() => {})
  }
  function sportsKid(name?: string | null) { const n = (name || '').trim(); return n ? n.charAt(0).toUpperCase() + n.slice(1).toLowerCase() : 'Sports' }
  function sportsTitle(e: { child_name?: string | null; sport?: string | null; event_type?: string | null }) {
    return [sportsKid(e.child_name), e.sport, e.event_type].filter(Boolean).join(' ')
  }
  function sportsAsCal(e: SportsEv): CalendarEvent {
    return { id: -Math.abs(e.id), title: sportsTitle(e), description: e.game_details || '', folder: (e.child_name || 'FAMILY').toUpperCase(), date: e.event_date, time: e.event_time || undefined, created_at: '' }
  }
  // Big calendar only: All, School only, or Sports only. Home's This week keeps its own on/off switches.
  const SCHOOL_ID_BASE = 2000000000
  function schoolAsCal(): CalendarEvent[] {
    return riverItems.filter(i => i.kind === 'school' && i.event_date).map((i, idx) => ({
      id: -(SCHOOL_ID_BASE + idx), title: `${i.done ? '✓ ' : ''}${kidInitial(i.kid) ? kidInitial(i.kid) + ' · ' : ''}${i.subject}`, description: i.summary || '',
      folder: kidInitial(i.kid) ? (i.kid as string).toUpperCase() : 'SCHOOL', date: i.event_date as string, time: undefined, created_at: '',
    }))
  }
  function kidInitial(kid?: string | null) {
    return ({ stryker: 'S', maverick: 'M', cannon: 'C', missile: 'Mi' } as Record<string, string>)[(kid || '').toLowerCase()] || ''
  }
  // Shows a kid's events as "Mi · Dr. visit" in their color. Display only, the saved title is not changed.
  function evLabel(ev: CalendarEvent) {
    if (ev.id <= -SCHOOL_ID_BASE) return ev.title
    const kid = (ev.folder || '').toLowerCase()
    const ini = kidInitial(kid)
    if (!ini) return ev.title
    const re = ({ stryker: /\bstryker(?:'s)?\b/i, maverick: /\b(?:maverick|mav)(?:'s)?\b/i, cannon: /\bcannon(?:'s)?\b/i, missile: /\bmis+i?le(?:'s)?\b/i } as Record<string, RegExp>)[kid]
    const rest = (re ? ev.title.replace(re, '') : ev.title).replace(/\s{2,}/g, ' ').replace(/^[\s,:\-]+/, '').trim()
    return <><span className="font-bold">{ini} · </span>{rest || ev.title}</>
  }
  function isSchoolEvent(e: CalendarEvent) { return /school|trinity/i.test(e.folder || '') }
  function weekEventsFor(dayKey: string): CalendarEvent[] {
    const base = weekFilter === 'sports' ? sportsEvents.map(sportsAsCal)
      : weekFilter === 'school' ? events.filter(isSchoolEvent)
      : weekFilter === 'events' ? events.filter(e => !isSchoolEvent(e))
      : [...events, ...sportsEvents.map(sportsAsCal)]
    return base.filter(ev => ev.date === dayKey).sort((a, b) => (a.time || '').localeCompare(b.time || ''))
  }
  function schoolItemFromCal(id: number) {
    const list = riverItems.filter(i => i.kind === 'school' && i.event_date)
    return list[-id - SCHOOL_ID_BASE] || null
  }
  function calEventsBig(): CalendarEvent[] {
    if (calFilter === 'sports') return sportsEvents.map(sportsAsCal)
    if (calFilter === 'school') return [...events.filter(isSchoolEvent), ...schoolAsCal()]
    if (calFilter === 'events') return events.filter(e => !isSchoolEvent(e))
    return [...events, ...sportsEvents.map(sportsAsCal), ...schoolAsCal()]
  }
  function setCalFilterSaved(v: 'events' | 'all' | 'school' | 'sports') {
    setCalFilter(v); try { localStorage.setItem('sl_cal_filter2', v) } catch {}
  }
  const renderCalFilter = (which: 'cal' | 'week' = 'cal') => (
    <div className="flex gap-1 shrink-0">
      {([['events', 'Events', '#A16207', '#FEF3C7'], ['school', 'School', '#DB2777', '#FFE4F3'], ['sports', 'Sports', '#15803D', '#DFF5E6'], ['all', 'All', '#7a5c5c', '#F5EDEA']] as const).map(([v, label, main, tint]) => (
        <button key={v} onClick={() => which === 'cal' ? setCalFilterSaved(v) : (setWeekFilter(v), (() => { try { localStorage.setItem('sl_week_filter2', v) } catch {} })())} className="text-[11px] px-2.5 py-1 rounded-full border whitespace-nowrap transition-colors"
          style={(which === 'cal' ? calFilter : weekFilter) === v ? { backgroundColor: tint, borderColor: main, color: main, fontWeight: 600 } : { backgroundColor: '#fff', borderColor: '#f0d9d0', color: '#b8958a' }}>{label}</button>
      ))}
    </div>
  )
  function calEventsAll(): CalendarEvent[] {
    return showSports ? [...events, ...sportsEvents.map(sportsAsCal)] : events
  }
  function reloadRiver() {
    fetch('/api/river/inbox', { cache: 'no-store' }).then(r => r.ok ? r.json() : { items: [] }).then(d => { setRiverItems(d.items || []); setRiverFolders(d.folders || []); setRiverLoaded(true) }).catch(() => setRiverLoaded(true))
  }
  async function saveSchool() {
    const f = schoolForm
    if (!f.subject?.trim() || !f.event_date) { alert('Add what it is and the date.'); return }
    setSchoolSaving(true)
    const r = await fetch('/api/river/inbox', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(f) })
    setSchoolSaving(false)
    if (!r.ok) { alert('Could not save, please try again.'); return }
    setSchoolForm({}); setSchoolFormOpen(false); if (weekFilter !== 'school' && weekFilter !== 'all') { setWeekFilter('school'); try { localStorage.setItem('sl_week_filter2', 'school') } catch {} } reloadRiver()
  }
  function schoolFor(dayKey: string) {
    return riverItems.filter(i => i.kind === 'school' && i.event_date === dayKey).sort((a, b) => (a.kid || '').localeCompare(b.kid || ''))
  }
  function toggleSchool() {
    setShowSchool(v => { const n = !v; try { localStorage.setItem('sl_show_school', n ? 'on' : 'off') } catch {} ; return n })
  }
  function toggleSports() {
    setShowSports(v => { const n = !v; try { localStorage.setItem('sl_show_sports', n ? 'on' : 'off') } catch {} ; return n })
  }
  function sportsTime(t?: string | null) {
    if (!t) return ''
    const m = t.match(/^(\d{1,2}):(\d{2})$/)
    if (!m) return t
    const h = +m[1]; return `${h % 12 || 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`
  }
  const SPORTS_LABELS: [string, string][] = [['team_name', 'Team'], ['time_to_arrive', 'Arrive by'], ['location', 'Where'], ['field_court', 'Field or court'], ['uniform', 'Uniform'], ['game_1_time', 'Game 1'], ['game_2_time', 'Game 2'], ['game_3_time', 'Game 3'], ['chaperone', 'Driving'], ['game_details', 'Notes']]
  const renderSportsToggle = () => (
    <button onClick={toggleSports} title={showSports ? 'Hide sports' : 'Show sports'}
      className={`text-[11px] px-2.5 py-1 rounded-full border whitespace-nowrap shrink-0 transition-colors ${showSports ? 'bg-[#DFF5E6] border-[#15803D] text-[#15803D]' : 'bg-white border-[#f0d9d0] text-[#b8958a]'}`}>
      Sports {showSports ? 'on' : 'off'}
    </button>
  )

  const getEventsForDate = (date: Date) => {
    const dateStr = date.toISOString().split('T')[0]
    return calEventsBig().filter(event => event.date === dateStr).sort((a, b) => (a.time || '').localeCompare(b.time || ''))
  }
  // Calendar chips show 9:30 instead of 9:30 AM, order still follows the real time
  const shortTime = (t: string) => formatEventTime(t).replace(/\s?[AP]\.?M\.?$/i, '')

  const getFolderColor = (folderName: string) => {
    // Kids match the Sports Schedule app, Family (PERSONAL) is yellow, School is pink
    const SPORTS_COLORS: Record<string, string> = { STRYKER: '#15803D', MAVERICK: '#7E22CE', CANNON: '#BE123C', MISSILE: '#1D4ED8', PERSONAL: '#A16207', FAMILY: '#A16207', SCHOOL: '#DB2777' }
    const fixed = SPORTS_COLORS[(folderName || '').toUpperCase()]
    if (fixed) return fixed
    const folder = folders.find(f => f.name === folderName)
    return folder?.color || '#6B7280' // Default gray
  }

  const formatEventDate = (dateStr: string) => {
    const date = new Date(dateStr + 'T12:00:00')
    const today = new Date()
    const tomorrow = new Date(today)
    tomorrow.setDate(tomorrow.getDate() + 1)
    
    if (dateStr === today.toISOString().split('T')[0]) return 'Today'
    if (dateStr === tomorrow.toISOString().split('T')[0]) return 'Tomorrow'
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', weekday: 'short' })
  }

  const renderFullCalendar = () => {
    const currentDate = new Date(calendarDate)
    
    const generateCalendarDays = () => {
      if (calendarView === 'month') {
        const firstDay = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1)
        const lastDay = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0)
        const startDate = new Date(firstDay)
        startDate.setDate(startDate.getDate() - firstDay.getDay()) // Start from Sunday
        
        const days = []
        for (let i = 0; i < 42; i++) { // 6 weeks
          const day = new Date(startDate)
          day.setDate(startDate.getDate() + i)
          days.push(day)
        }
        return days
      } else if (calendarView === 'week') {
        const startOfWeek = new Date(currentDate)
        startOfWeek.setDate(currentDate.getDate() - currentDate.getDay())
        const days = []
        for (let i = 0; i < 7; i++) {
          const day = new Date(startOfWeek)
          day.setDate(startOfWeek.getDate() + i)
          days.push(day)
        }
        return days
      } else if (calendarView === 'day') {
        return [new Date(currentDate)]
      } else { // year
        const months = []
        for (let i = 0; i < 12; i++) {
          months.push(new Date(currentDate.getFullYear(), i, 1))
        }
        return months
      }
    }

    const navigateCalendar = (direction: 'prev' | 'next') => {
      const newDate = new Date(calendarDate)
      if (calendarView === 'month') {
        newDate.setMonth(newDate.getMonth() + (direction === 'next' ? 1 : -1))
      } else if (calendarView === 'week') {
        newDate.setDate(newDate.getDate() + (direction === 'next' ? 7 : -7))
      } else if (calendarView === 'day') {
        newDate.setDate(newDate.getDate() + (direction === 'next' ? 1 : -1))
      } else { // year
        newDate.setFullYear(newDate.getFullYear() + (direction === 'next' ? 1 : -1))
      }
      setCalendarDate(newDate)
    }

    const getCalendarTitle = () => {
      if (calendarView === 'month') {
        return currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
      } else if (calendarView === 'week') {
        const startOfWeek = new Date(currentDate)
        startOfWeek.setDate(currentDate.getDate() - currentDate.getDay())
        const endOfWeek = new Date(startOfWeek)
        endOfWeek.setDate(startOfWeek.getDate() + 6)
        return `${startOfWeek.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - ${endOfWeek.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
      } else if (calendarView === 'day') {
        return currentDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
      } else {
        return currentDate.getFullYear().toString()
      }
    }

    const isToday = (date: Date) => {
      const today = new Date()
      return date.toDateString() === today.toDateString()
    }

    const isCurrentMonth = (date: Date) => {
      return date.getMonth() === currentDate.getMonth()
    }

    return (
      <div className="bg-[#fffaf6] rounded-xl p-3 md:p-6 mt-3 md:mt-6">
        {/* Calendar Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2 md:mb-6">
          <div className="flex flex-wrap items-center gap-1.5 md:gap-4">
            <h2 className="text-base md:text-xl font-bold text-[#6f5460] whitespace-nowrap">Calendar</h2>
            {renderCalFilter()}
            <div className="flex gap-1 bg-[#f3e5ea] rounded-lg p-1">
              {(['month', 'week', 'day', 'year'] as const).map(view => (
                <button
                  key={view}
                  onClick={() => setCalendarView(view)}
                  className={`px-1 md:px-3 py-0.5 md:py-1 rounded text-xs md:text-sm font-medium transition-all ${
                    calendarView === view 
                      ? 'bg-blue-600 text-[#6f5460]' 
                      : 'text-[#a68592] hover:text-[#6f5460] hover:bg-[#252545]'
                  }`}
                >
                  <span className="whitespace-nowrap">{view.charAt(0).toUpperCase() + view.slice(1)}</span>
                </button>
              ))}
            </div>
          </div>
          
          <div className="flex items-center gap-1 md:gap-4">
            <div className="text-xs md:text-lg font-medium text-[#6f5460] whitespace-nowrap">{getCalendarTitle()}</div>
            <div className="flex gap-1">
              <button
                onClick={() => navigateCalendar('prev')}
                className="p-1 md:p-2 text-[#a68592] hover:text-[#6f5460] transition-colors"
              >
                ←
              </button>
              <button
                onClick={() => setCalendarDate(new Date())}
                className="px-2 md:px-3 py-0.5 md:py-1 text-xs md:text-sm bg-[#f3e5ea] text-[#a68592] hover:text-[#6f5460] rounded transition-colors whitespace-nowrap"
              >
                Today
              </button>
              <button
                onClick={() => navigateCalendar('next')}
                className="p-1 md:p-2 text-[#a68592] hover:text-[#6f5460] transition-colors"
              >
                →
              </button>
            </div>
          </div>
        </div>

        {/* Calendar Grid */}
        <div className="calendar-grid">
          {calendarView === 'month' && (
            <>
              {/* Day headers */}
              <div className="grid grid-cols-7 gap-px mb-2">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                  <div key={day} className="p-2 text-center text-sm font-medium text-[#a68592]">
                    {day}
                  </div>
                ))}
              </div>
              
              {/* Calendar days */}
              <div className="grid grid-cols-7 gap-0.5 md:gap-px">
                {generateCalendarDays().map((day, index) => {
                  const dayEvents = getEventsForDate(day)
                  const isPastDate = isPastDay(day.toISOString().split('T')[0])
                  return (
                    <div
                      key={index}
                      className={`min-h-[80px] md:min-h-[100px] p-1 md:p-2 bg-[#f3e5ea] border border-[#e4cfd7] cursor-pointer hover:bg-[#ecd8e1] transition-colors ${
                        !isCurrentMonth(day) ? 'opacity-50' : ''
                      } ${isToday(day) ? 'ring-2 ring-blue-500' : ''} ${
                        isPastDate ? 'bg-gray-900 opacity-60' : ''
                      } ${draggedEvent && !isPastDate ? 'border-blue-500 border-2' : ''}`}
                      onClick={() => addEvent(day.toISOString().split('T')[0])}
                      onDragOver={handleDragOver}
                      onDrop={(e) => handleDrop(e, day)}
                    >
                      <div className={`text-xs md:text-sm mb-1 ${isToday(day) ? 'font-bold text-blue-400' : isPastDate ? 'text-[#b497a1]' : 'text-[#8b6f79]'}`}>
                        {day.getDate()}
                      </div>
                      <div className="space-y-1">
                        {dayEvents.map(event => (
                          <div
                            key={event.id}
                            draggable={calendarView === 'month'}
                            onDragStart={(e) => handleDragStart(e, event)}
                            className={`text-xs p-1 rounded truncate cursor-pointer ${
                              calendarView === 'month' ? 'cursor-move hover:opacity-80' : ''
                            } ${draggedEvent?.id === event.id ? 'opacity-50' : ''}`}
                            style={{ backgroundColor: getFolderColor(event.folder || 'PERSONAL') + '40', color: getFolderColor(event.folder || 'PERSONAL') }}
                            onClick={(e) => { e.stopPropagation(); editEvent(event) }}
                            title={calendarView === 'month' ? 'Drag to reschedule or click to edit' : 'Click to edit'}
                          >
                            <span className={isPastEvent(event) ? 'line-through text-[#a68592] opacity-60' : ''}>
                              {event.time && `${shortTime(event.time)} `}{evLabel(event)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            </>
          )}

          {calendarView === 'week' && (
            <>
              <div className="grid grid-cols-7 gap-4">
                {generateCalendarDays().map((day, index) => {
                  const dayEvents = getEventsForDate(day)
                  return (
                    <div key={index} className={`bg-[#f3e5ea] rounded-lg p-3 ${
                      isPastDay(day.toISOString().split('T')[0]) ? 'bg-gray-900 opacity-60' : ''
                    }`}>
                      <div className={`text-center mb-3 ${isToday(day) ? 'font-bold text-blue-400' : isPastDay(day.toISOString().split('T')[0]) ? 'text-[#b497a1]' : 'text-[#8b6f79]'}`}>
                        <div className="text-xs">{day.toLocaleDateString('en-US', { weekday: 'short' })}</div>
                        <div className="text-lg">{day.getDate()}</div>
                      </div>
                      <div className="space-y-1 min-h-[200px]">
                        {dayEvents.map(event => (
                          <div
                            key={event.id}
                            className="text-xs p-2 rounded cursor-pointer"
                            style={{ backgroundColor: getFolderColor(event.folder || 'PERSONAL') + '40', color: getFolderColor(event.folder || 'PERSONAL') }}
                            onClick={() => editEvent(event)}
                          >
                            <span className={isPastEvent(event) ? 'line-through text-[#a68592] opacity-60' : ''}>
                              {event.time && `${shortTime(event.time)} `}{evLabel(event)}
                            </span>
                          </div>
                        ))}
                        <button
                          onClick={() => addEvent(day.toISOString().split('T')[0])}
                          className="w-full text-xs text-[#b497a1] hover:text-[#8b6f79] p-1 transition-colors"
                        >
                          + Add
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </>
          )}

          {calendarView === 'day' && (
            <div className="bg-[#f3e5ea] rounded-lg p-4">
              <div className="mb-4">
                <div className="text-lg font-medium text-[#6f5460]">
                  {currentDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                </div>
              </div>
              <div className="space-y-2">
                {getEventsForDate(currentDate).map(event => (
                  <div
                    key={event.id}
                    className="p-3 rounded-lg cursor-pointer flex items-center justify-between hover:bg-[#252545] transition-colors"
                    style={{ backgroundColor: getFolderColor(event.folder || 'PERSONAL') + '20', borderLeft: `4px solid ${getFolderColor(event.folder || 'PERSONAL')}` }}
                    onClick={() => editEvent(event)}
                  >
                    <div>
                      <div className={`font-medium ${isPastEvent(event) ? 'line-through text-[#a68592] opacity-60' : 'text-[#6f5460]'}`}>
                        {evLabel(event)}
                      </div>
                      {event.time && <div className="text-sm text-[#a68592]">{formatEventTime(event.time)}</div>}
                    </div>
                    <button
                      onClick={(e) => { e.stopPropagation(); deleteEventById(event.id) }}
                      className="text-[#b497a1] hover:text-red-400 transition-colors"
                    >
                      ×
                    </button>
                  </div>
                ))}
                <button
                  onClick={() => addEvent(currentDate.toISOString().split('T')[0])}
                  className="w-full p-3 text-[#b497a1] hover:text-[#6f5460] bg-[#f3e5ea] hover:bg-[#252545] rounded-lg transition-colors border-2 border-dashed border-gray-600"
                >
                  + Add Event
                </button>
              </div>
            </div>
          )}

          {calendarView === 'year' && (
            <div className="grid grid-cols-3 gap-4">
              {generateCalendarDays().map((month, index) => {
                const monthEvents = calEventsBig().filter(event => {
                  const eventDate = new Date(event.date)
                  return eventDate.getFullYear() === month.getFullYear() && 
                         eventDate.getMonth() === month.getMonth()
                })
                return (
                  <div 
                    key={index} 
                    className="bg-[#f3e5ea] rounded-lg p-3 cursor-pointer hover:bg-[#ecd8e1] transition-colors"
                    onClick={() => {
                      setCalendarDate(month)
                      setCalendarView('month')
                    }}
                  >
                    <div className="font-medium text-[#6f5460] mb-2">
                      {month.toLocaleDateString('en-US', { month: 'long' })}
                    </div>
                    <div className="text-sm text-[#a68592]">
                      {monthEvents.length} events
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    )
  }

  const renderCalendarPanel = () => (
    <div className="w-full md:w-80 bg-[#fffaf6] rounded-xl p-3 md:p-4 h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold text-[#6f5460]">
          {currentMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
        </h3>
        <div className="flex gap-1">
          <button
            onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1))}
            className="p-1 text-[#a68592] hover:text-[#6f5460] transition-colors"
          >
            ‹
          </button>
          <button
            onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1))}
            className="p-1 text-[#a68592] hover:text-[#6f5460] transition-colors"
          >
            ›
          </button>
        </div>
      </div>

      <div className="flex flex-col flex-1 min-h-0">
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-sm font-medium text-[#8b6f79]">This Week's Events</h4>
          <label className="flex items-center gap-2 text-xs text-[#a68592]">
            <input
              type="checkbox"
              checked={hidePastThisWeek}
              onChange={(e) => setHidePastThisWeek(e.target.checked)}
              className="w-3 h-3 rounded border-gray-600 bg-[#f3e5ea] text-blue-500 focus:ring-blue-500 focus:ring-offset-0"
            />
            Hide Past
          </label>
        </div>
        <div className="flex-1 max-h-[320px] overflow-y-auto space-y-2">
          {getThisWeekEvents()
            .filter(event => !hidePastThisWeek || !isPastEvent(event))
            .map(event => {
              const isPast = isPastEvent(event)
              return (
                <div 
                  key={event.id} 
                  className={`p-2 bg-[#f3e5ea] rounded-lg border-l-4 cursor-pointer hover:bg-[#ecd8e1] transition-colors ${isPast ? 'opacity-60' : ''}`}
                  style={{ borderLeftColor: getFolderColor(event.folder || 'PERSONAL') }}
                  onClick={() => editEvent(event)}
                >
                  <div className={`font-medium text-sm ${isPast ? 'line-through text-[#a68592] opacity-60' : 'text-[#6f5460]'}`}>
                    {event.title}
                  </div>
                  <div className="text-xs text-[#a68592]">
                    {formatEventDate(event.date)}
                    {event.time && ` • ${toNYTimeDisplay(event.date + 'T' + event.time + ':00')}`}
                  </div>
                </div>
              )
            })}
          {getThisWeekEvents().filter(event => !hidePastEvents || !isPastEvent(event)).length === 0 && (
            <div className="text-sm text-[#b497a1] italic">
              {hidePastEvents ? 'No upcoming events this week' : 'No events this week'}
            </div>
          )}
        </div>
      </div>

      <div className="space-y-2 mt-4">
        <button
          onClick={() => {
            // Create a new event template and open Event Details modal
            const todayNY = getTodayNY()
            const newEvent: CalendarEvent = {
              id: 0, // Temporary ID for new event
              title: '',
              description: '',
              folder: 'PERSONAL', // Default folder
              date: todayNY, // Today in NY timezone
              time: '',
              endTime: undefined,
              created_at: new Date().toISOString()
            }
            setEditingEvent(newEvent)
          }}
          className="w-full bg-blue-600 hover:bg-blue-700 text-[#6f5460] py-2 px-3 rounded-lg text-sm font-medium transition-colors"
        >
          Add Event
        </button>
        <button className="w-full bg-gray-700 hover:bg-gray-600 text-[#6f5460] py-2 px-3 rounded-lg text-sm font-medium transition-colors">
          Full Calendar
        </button>
      </div>
    </div>
  )

  const getChecklistItems = (type: 'daily-digest' | 'send-outs') => {
    let items = tasks.filter(t => t.folder === type)
    if (hideCompleted[type === 'daily-digest' ? 'digest' : 'sendouts']) {
      items = items.filter(t => !t.completed)
    }
    return items
  }

  const getTodayDate = () => new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'America/New_York' })
  const getTodayKey = () => new Date(getTodayNY() + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', timeZone: 'America/New_York' }).toLowerCase()
  const getTodayTasks = (board: 'jaclyn' | 'river' = 'jaclyn') => tasks.filter(task => task.board === board && task.day_of_week === getTodayKey())
  const getTodayEvents = () => events.filter(event => event.date === getTodayNY())
  const getCurrentWeekStart = (): string => {
    const nyNow = new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) + 'T12:00:00')
    const day = nyNow.getDay()
    const monday = new Date(nyNow)
    monday.setDate(nyNow.getDate() - (day === 0 ? 6 : day - 1))
    return monday.toISOString().split('T')[0]
  }

  const getNextWeekStart = (): string => {
    const nyNow = new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) + 'T12:00:00')
    const day = nyNow.getDay()
    const monday = new Date(nyNow)
    monday.setDate(nyNow.getDate() - (day === 0 ? 6 : day - 1) + 7)
    return monday.toISOString().split('T')[0]
  }

  const getCurrentWeekMissions = (): WeeklyMission[] => {
    const ws = getCurrentWeekStart()
    return weeklyMissions.filter(m => m.week_start === ws).sort((a, b) => a.slot - b.slot || a.sort_order - b.sort_order)
  }

  const getActiveMission = (): WeeklyMission | null => {
    const missions = getCurrentWeekMissions()
    // First incomplete mission is the active one
    return missions.find(m => !m.completed) || null
  }

  const fetchWeekendCards = async () => {
    if (weekendCardsLoadedRef.current) return
    weekendCardsLoadedRef.current = true
    setWeekendCardsLoading(true)
    setWeekendCardsError(false)
    try {
      const res = await fetch('/api/weekend-cards')
      if (!res.ok) throw new Error('Failed')
      const data = await res.json()
      setWeekendCards(data)
    } catch {
      setWeekendCardsError(true)
    } finally {
      setWeekendCardsLoading(false)
    }
  }

  const generateWeekendAudio = async () => {
    if (weekendAudioLoading) return
    // If already generated, just toggle play/pause
    if (weekendAudioUrl && weekendAudioRef.current) {
      if (weekendAudioPlaying) {
        weekendAudioRef.current.pause()
        setWeekendAudioPlaying(false)
      } else {
        weekendAudioRef.current.play()
        setWeekendAudioPlaying(true)
      }
      return
    }
    setWeekendAudioLoading(true)
    setWeekendAudioError(false)
    try {
      const res = await fetch('/api/weekend-audio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(weekendCards)
      })
      if (!res.ok) throw new Error('Failed')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      setWeekendAudioUrl(url)
      const audio = new Audio(url)
      weekendAudioRef.current = audio
      audio.onended = () => setWeekendAudioPlaying(false)
      audio.onpause = () => setWeekendAudioPlaying(false)
      audio.onplay = () => setWeekendAudioPlaying(true)
      audio.play()
      setWeekendAudioPlaying(true)
    } catch {
      setWeekendAudioError(true)
    } finally {
      setWeekendAudioLoading(false)
    }
  }

  const toggleMissionComplete = async (mission: WeeklyMission) => {
    const updated = { ...mission, completed: !mission.completed, updated_at: new Date().toISOString() }
    setWeeklyMissions(prev => prev.map(m => m.id === mission.id ? updated : m))
    await supabase.from('weekly_missions').update({ completed: !mission.completed, updated_at: new Date().toISOString() }).eq('id', mission.id)
  }

  const addWeeklyMission = async (title: string, weekStart: string, slot?: number, roadmapTaskId?: number) => {
    if (!title.trim()) return
    const existing = weeklyMissions.filter(m => m.week_start === weekStart)
    const nextSlot = slot ?? (existing.length + 1)
    const { data } = await supabase.from('weekly_missions').insert({
      week_start: weekStart, slot: nextSlot, title: title.trim(),
      source_type: roadmapTaskId ? 'roadmap' : 'manual',
      roadmap_task_id: roadmapTaskId || null,
      completed: false, rolled_over: false, sort_order: existing.length
    }).select().single()
    if (data) setWeeklyMissions(prev => [...prev, data])
    return data
  }

  const deleteWeeklyMission = async (id: number) => {
    setWeeklyMissions(prev => prev.filter(m => m.id !== id))
    await supabase.from('weekly_missions').delete().eq('id', id)
  }

  const rolloverMission = async (mission: WeeklyMission, nextWeekStart: string) => {
    // Mark current as rolled over
    await supabase.from('weekly_missions').update({ rolled_over: true, updated_at: new Date().toISOString() }).eq('id', mission.id)
    setWeeklyMissions(prev => prev.map(m => m.id === mission.id ? { ...m, rolled_over: true } : m))
    // Create new mission for next week
    await addWeeklyMission(mission.title, nextWeekStart, undefined, mission.roadmap_task_id || undefined)
  }

  const getCurrentPhase = (): string => {
    if (roadmapPhases.length === 0) return ROADMAP_PHASES[0]?.name || 'Phase 1'
    const sorted = [...roadmapPhases].sort((a, b) => a.sort_order - b.sort_order)
    for (let i = 0; i < sorted.length; i++) {
      const phase = sorted[i]
      const milestones = roadmapMilestones.filter(m => m.phase_id === phase.id).sort((a, b) => a.sort_order - b.sort_order)
      const allDone = milestones.length > 0 && milestones.every((m, mi) =>
        !!phaseProgress[m.id.toString()] || !!phaseProgress[`${i}-${mi}`]
      )
      if (!allDone) return phase.name
    }
    return (sorted[sorted.length - 1]?.name || 'Phase Complete') + ' ✓ Complete'
  }

  const getDayType = () => {
    const day = getTodayKey()
    if (day === 'monday' || day === 'tuesday') return 'mission'
    if (day === 'wednesday' || day === 'thursday') return 'support'
    if (day === 'friday') return 'reset'
    return 'weekend'
  }
  // Computed values used across multiple render functions
  const nextRoadmapTask = roadmapTasks.find(t => !t.completed)
  const nextLifeAdminItem = lifeAdminCards.find(c => c.column_key === 'priority' && !c.completed)

  // v2.1 Timer helpers
  const startTimer = (key: string, preset: number) => {
    const presetSeconds = preset * 60
    const startTime = Date.now()
    setActiveTimers(prev => ({ ...prev, [key]: { seconds: presetSeconds, running: true, preset, startTime } }))
    // Persist startTime to Supabase
    supabase.from('user_prefs').upsert({ key: `timer_start_${key}`, value: { startTime, preset }, updated_at: new Date().toISOString() }).then(() => {})
    if (timerIntervalRef.current[key]) clearInterval(timerIntervalRef.current[key])
    timerIntervalRef.current[key] = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTime) / 1000)
      const remaining = Math.max(0, presetSeconds - elapsed)
      setActiveTimers(prev => {
        if (!prev[key]?.running) return prev
        if (remaining <= 0) {
          clearInterval(timerIntervalRef.current[key])
          supabase.from('user_prefs').delete().match({ key: `timer_start_${key}` }).then(() => {})
          return { ...prev, [key]: { ...prev[key], seconds: 0, running: false } }
        }
        return { ...prev, [key]: { ...prev[key], seconds: remaining } }
      })
    }, 1000)
  }
  const stopTimer = (key: string) => {
    if (timerIntervalRef.current[key]) clearInterval(timerIntervalRef.current[key])
    supabase.from('user_prefs').delete().match({ key: `timer_start_${key}` }).then(() => {})
    setActiveTimers(prev => ({ ...prev, [key]: { ...prev[key], running: false } }))
  }
  const resetTimer = (key: string) => {
    if (timerIntervalRef.current[key]) clearInterval(timerIntervalRef.current[key])
    supabase.from('user_prefs').delete().match({ key: `timer_start_${key}` }).then(() => {})
    setActiveTimers(prev => {
      const t = prev[key]
      if (!t) return prev
      return { ...prev, [key]: { ...t, seconds: t.preset * 60, running: false } }
    })
  }
  const editTimerPreset = (key: string, newMinutes: number) => {
    if (timerIntervalRef.current[key]) clearInterval(timerIntervalRef.current[key])
    setActiveTimers(prev => ({ ...prev, [key]: { seconds: newMinutes * 60, running: false, preset: newMinutes } }))
  }
  const TimerBlock = ({ timerKey, defaultMinutes }: { timerKey: string; defaultMinutes: number; label: string }) => {
    const timer = activeTimers[timerKey]
    const displaySecs = timer?.seconds ?? (defaultMinutes * 60)
    const mins = Math.floor(displaySecs / 60)
    const secs = displaySecs % 60
    const isRunning = timer?.running ?? false
    const isDone = timer?.seconds === 0
    const isEditing = editingTimerKey === timerKey
    return (
      <div className="flex items-center gap-2 mt-2 flex-wrap">
        <button
          onClick={() => isRunning ? stopTimer(timerKey) : startTimer(timerKey, timer?.preset ?? defaultMinutes)}
          className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${isRunning ? 'bg-[#f6c94e] text-[#3d2c2c]' : isDone ? 'bg-[#4caf7d] text-white' : 'bg-[#e8917a] text-white'}`}
        >
          {isRunning ? '⏸ Pause' : isDone ? '✓ Done' : '▶ Start'}
        </button>
        {timer && (
          <span className={`text-xs font-mono font-medium ${isRunning ? 'text-[#e8917a]' : isDone ? 'text-[#4caf7d]' : 'text-[#3d2c2c]'}`}>
            {String(mins).padStart(2,'0')}:{String(secs).padStart(2,'0')}
          </span>
        )}
        {isEditing ? (
          <form onSubmit={e => { e.preventDefault(); const n = parseInt(editingTimerInput); if (n > 0 && n <= 300) editTimerPreset(timerKey, n); setEditingTimerKey(null) }} className="flex items-center gap-1">
            <input autoFocus type="number" value={editingTimerInput} onChange={e => setEditingTimerInput(e.target.value)} className="w-14 text-xs rounded px-1.5 py-1 border border-[#e4cfd7] text-[#3d2c2c] bg-white outline-none" min="1" max="300" />
            <button type="submit" className="text-xs text-[#4caf7d] font-medium">Set</button>
            <button type="button" onClick={() => setEditingTimerKey(null)} className="text-xs text-[#b497a1]">✕</button>
          </form>
        ) : (
          <button onClick={() => { setEditingTimerInput(String(timer?.preset ?? defaultMinutes)); setEditingTimerKey(timerKey) }} className="text-[10px] text-[#b497a1] hover:text-[#9f6b7c] transition-colors">{timer?.preset ?? defaultMinutes} min ✎</button>
        )}
        {timer && !isRunning && timer.seconds !== (timer.preset * 60) && timer.seconds > 0 && (
          <button onClick={() => resetTimer(timerKey)} className="text-[10px] text-[#b497a1] hover:text-[#9f6b7c] transition-colors">↺ Reset</button>
        )}
      </div>
    )
  }

  const renderTimer = (timerKey: string, defaultMinutes: number) => (
    <TimerBlock timerKey={timerKey} defaultMinutes={defaultMinutes} label={timerKey} />
  )

  const renderSectionCard = (title: string, content: React.ReactNode) => (
    <details className="bg-[#fffaf6] rounded-2xl overflow-hidden group">
      <summary className="list-none cursor-pointer px-4 py-3 flex items-center justify-between text-sm text-gray-200 font-medium">
        <span>{title}</span><span className="text-[#b497a1] group-open:rotate-180 transition-transform">⌄</span>
      </summary>
      <div className="px-4 pb-4 text-sm text-[#8b6f79]">{content}</div>
    </details>
  )
  const renderTodayView = () => {
    const dayType = getDayType()
    const todayNYKey = getTodayNY()
    const todayEvents = getTodayEvents()
    const activeMission = getActiveMission()
    const currentMissions = getCurrentWeekMissions()

    const dayLabel = dayType === 'mission' ? 'Mission Day' : dayType === 'support' ? 'Optional Support Day' : dayType === 'reset' ? 'Reset Day' : 'Weekend Rhythm'
    const dayBadgeColor = dayType === 'mission' ? 'bg-[#edf7f0] text-[#2d6a4f]' : dayType === 'support' ? 'bg-[#f0f0ff] text-[#4a4a9a]' : dayType === 'reset' ? 'bg-[#fff8ec] text-[#b07d0a]' : 'bg-[#f0f4ff] text-[#3d5a9a]'

    const ck = (key: string) => `${todayNYKey}__${key}`
    const checked = (key: string) => !!enoughForTodayChecked[ck(key)]
    const toggle = (key: string) => setEnoughForTodayChecked(prev => ({ ...prev, [ck(key)]: !prev[ck(key)] }))

    const EnoughItem = ({ itemKey, label, sub, timerMins, color = 'pink', dropdownContent }: { itemKey: string; label: string; sub?: string; timerMins?: number; color?: 'pink' | 'green' | 'yellow'; dropdownContent?: React.ReactNode }) => {
      const isChecked = checked(itemKey)
      if (isChecked && !showEnoughCompleted) return null
      if (isChecked && showEnoughCompleted) return (
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#edf7f0] border border-[#a8d5b5] opacity-60">
          <input type="checkbox" checked={true} onChange={() => toggle(itemKey)} className="w-3.5 h-3.5 rounded border-[#a8d5b5] bg-white shrink-0 accent-[#4caf7d]" />
          <span className="text-xs text-[#b8958a] line-through flex-1">{label}</span>
          <span className="text-xs text-[#4caf7d]">✓</span>
        </div>
      )
      const colorMap = {
        pink: 'bg-[#fdf0ec] border-[#f0d9d0]',
        green: 'bg-[#edf7f2] border-[#a8d5b5]',
        yellow: 'bg-[#fff8ec] border-[#f0d9d0]'
      }
      if (dropdownContent) {
        return (
          <details className={`rounded-2xl border transition-all ${colorMap[color]} group`}>
            <summary className="list-none cursor-pointer px-4 py-3">
              <div className="flex items-start gap-3">
                <input type="checkbox" checked={false} onChange={() => toggle(itemKey)}
                  className="w-4 h-4 mt-0.5 rounded border-[#f0d9d0] bg-white shrink-0 accent-[#e8917a]" onClick={e => e.stopPropagation()} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-[#3d2c2c]">{label}</div>
                  {sub && <div className="text-xs text-[#7a5c5c] mt-0.5">{sub}</div>}
                </div>
                <span className="text-[#b8958a] text-xs group-open:rotate-90 transition-transform mt-0.5">▸</span>
              </div>
            </summary>
            <div className="px-4 pb-4 pt-2 border-t border-[#f0d9d0]">
              {dropdownContent}
            </div>
          </details>
        )
      }
      return (
        <div className={`rounded-2xl px-4 py-3 border transition-all ${colorMap[color]}`}>
          <div className="flex items-start gap-3">
            <input type="checkbox" checked={false} onChange={() => toggle(itemKey)}
              className="w-4 h-4 mt-0.5 rounded border-[#f0d9d0] bg-white shrink-0 accent-[#e8917a]" />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-[#3d2c2c]">{label}</div>
              {sub && <div className="text-xs text-[#7a5c5c] mt-0.5">{sub}</div>}
            </div>
          </div>
          {timerMins && timerMins > 0 && renderTimer(`today-${itemKey}-${todayNYKey}`, timerMins)}
        </div>
      )
    }

    const MoreForTodayDrawer = () => (
      <details className="bg-[#fffdf9] rounded-2xl overflow-hidden border border-[#f0d9d0] group">
        <summary className="list-none cursor-pointer px-4 py-3 flex items-center justify-between text-sm text-[#3d2c2c] font-medium">
          <span>More for Today</span><span className="text-[#b8958a] group-open:rotate-180 transition-transform duration-200">⌄</span>
        </summary>
        <div className="px-4 pb-4 pt-3 space-y-2 border-t border-[#f0d9d0]">
          {[
            { label: 'Presence', sub: 'Phone at door by 3:30 · When today is done, be here now', key: 'more-presence' },
            { label: 'Workout', sub: 'Strength / Stretching · Walk or Pickleball', key: 'more-workout' },
            { label: 'Ground', sub: '3 slow breaths · Relax shoulders · Do the next thing, not everything', key: 'more-ground' }
          ].map(item => {
            const isChecked = checked(item.key)
            return (
              <div key={item.key} className={`flex items-start gap-3 rounded-xl px-3 py-2 ${isChecked ? 'opacity-50' : ''}`}>
                <input type="checkbox" checked={isChecked} onChange={() => toggle(item.key)}
                  className="w-4 h-4 mt-0.5 rounded border-[#f0d9d0] bg-white accent-[#e8917a] shrink-0" />
                <div>
                  <div className={`text-sm font-medium ${isChecked ? 'line-through text-[#b8958a]' : 'text-[#3d2c2c]'}`}>{item.label}</div>
                  <div className="text-xs text-[#7a5c5c]">{item.sub}</div>
                </div>
              </div>
            )
          })}
          <div className="pt-2 border-t border-[#f0d9d0] space-y-1.5">
            {[
              { label: 'Mission', tab: 'week' },
              { label: 'Tidy Life Admin', tab: 'life-admin' },
              { label: 'Tidy Parking Lot', tab: 'parking-lot' },
              { label: 'Calendar', tab: 'calendar' },
              { label: 'Thumb Equity', tab: 'thumb-equity' }
            ].map(link => (
              <button key={link.tab} onClick={() => setActiveTab(link.tab as any)}
                className="flex items-center gap-2 w-full text-left text-sm text-[#e8917a] hover:text-[#d4745d] transition-colors py-0.5">
                <span className="text-xs">→</span>{link.label}
              </button>
            ))}
          </div>
        </div>
      </details>
    )

    return (
      <div className="space-y-4 pb-24 md:pb-6">
        {/* Header */}
        <div className="bg-[#fffdf9] rounded-[28px] p-5 md:p-7 border border-[#f0d9d0] shadow-sm">
          <div className="flex flex-col gap-1 mb-4">
            <div className="text-xs uppercase tracking-[0.28em] text-[#b8958a]">STEELE LIFE</div>
            <div className="text-2xl md:text-3xl font-semibold text-[#3d2c2c]">Aligned. Abundant. Present.</div>
            <div className="text-sm text-[#7a5c5c]">{getTodayDate()}</div>
            <div className={`inline-flex items-center gap-2 mt-1 px-3 py-1.5 rounded-full text-sm font-semibold w-fit ${dayBadgeColor}`}>{dayLabel}</div>
          </div>

          {/* ENOUGH FOR TODAY — day-specific */}
          <div className="mb-4">
            <div className="flex items-center justify-between mb-2">
              <div className="text-xs uppercase tracking-[0.2em] text-[#b8958a]">Enough For Today</div>
              <div className="flex items-center gap-2">
                {Object.keys(enoughForTodayChecked).some(k => k.startsWith(todayNYKey) && enoughForTodayChecked[k]) && (
                  <button
                    onClick={() => setShowEnoughCompleted(prev => !prev)}
                    className="text-[10px] text-[#b8958a] hover:text-[#e8917a] transition-colors border border-[#f0d9d0] rounded-full px-2 py-0.5"
                  >
                    {showEnoughCompleted ? 'Hide completed' : 'Show completed'}
                  </button>
                )}
              </div>
            </div>
            <div className="space-y-2">

              {/* MON / TUE — Mission Day */}
              {dayType === 'mission' && (
                <>
                  {/* 2-hr Mission Block */}
                  {checked('mission') ? (
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#edf7f0] border border-[#a8d5b5] opacity-60">
                      <input type="checkbox" checked={true} onChange={() => toggle('mission')} className="w-3.5 h-3.5 rounded border-[#a8d5b5] bg-white shrink-0 accent-[#4caf7d]" />
                      <span className="text-xs text-[#b8958a] line-through flex-1">2-hour Mission Block</span>
                      <span className="text-xs text-[#4caf7d]">✓</span>
                    </div>
                  ) : (
                    <div className="rounded-2xl px-4 py-3 border bg-[#fdf0ec] border-[#f0d9d0]">
                      <div className="flex items-start gap-3">
                        <input type="checkbox" checked={false} onChange={() => toggle('mission')}
                          className="w-4 h-4 mt-0.5 rounded border-[#f0d9d0] bg-white shrink-0 accent-[#e8917a]" />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-semibold text-[#3d2c2c]">2-hour Mission Block</div>
                          {activeMission ? (
                            <div className="text-xs text-[#7a5c5c] mt-0.5">{activeMission.title}</div>
                          ) : (
                            <div className="text-xs text-[#b8958a] mt-0.5 italic">No mission set — assign one in This Week</div>
                          )}
                          {checked('mission') && (() => {
                            const next = currentMissions.find(m => !m.completed && m.id !== activeMission?.id)
                            return next ? <div className="text-xs text-[#4caf7d] mt-1 font-medium">Up next: {next.title}</div> : null
                          })()}
                        </div>
                        {activeMission && (
                          <input type="checkbox" checked={activeMission.completed} onChange={() => toggleMissionComplete(activeMission)}
                            className="w-4 h-4 mt-0.5 rounded border-[#f0d9d0] bg-white shrink-0 accent-[#4caf7d]" />
                        )}
                      </div>
                      {renderTimer(`today-mission-${todayNYKey}`, 120)}
                    </div>
                  )}

                  {/* Admin */}
                  <EnoughItem itemKey="admin" label="15 min Admin" sub={nextLifeAdminItem?.title || 'One concrete life or business admin item'} timerMins={15} />
                </>
              )}

              {/* WED / THU — Support Day */}
              {dayType === 'support' && (
                <details className={`rounded-2xl border transition-all ${checked('support-block') ? 'bg-[#edf7f0] border-[#a8d5b5]' : 'bg-[#f0f0ff] border-[#d8d8f8]'} group`}>
                  <summary className="list-none cursor-pointer px-4 py-3">
                    <div className="flex items-center gap-3">
                      <input type="checkbox" checked={checked('support-block')} onChange={e => { e.stopPropagation(); toggle('support-block') }}
                        className="w-4 h-4 rounded border-[#d8d8f8] bg-white shrink-0 accent-[#e8917a]" onClick={e => e.stopPropagation()} />
                      <div className="flex-1">
                        <div className={`text-sm font-semibold ${checked('support-block') ? 'line-through text-[#b8958a]' : 'text-[#3d2c2c]'}`}>Optional Support Day</div>
                        <div className="text-xs text-[#7a5c5c] mt-0.5">Tap to expand options</div>
                      </div>
                      <span className="text-[#b8958a] text-xs group-open:rotate-90 transition-transform">▸</span>
                    </div>
                  </summary>
                  <div className="px-4 pb-3 pt-2 border-t border-[#d8d8f8] space-y-2">
                    {activeMission && (
                      <div className="flex items-center gap-3 text-sm">
                        <input type="checkbox" checked={activeMission.completed} onChange={() => toggleMissionComplete(activeMission)}
                          className="w-4 h-4 rounded border-[#d8d8f8] bg-white shrink-0 accent-[#4caf7d]" />
                        <div>
                          <div className="text-[#3d2c2c] font-medium">Finish Mission</div>
                          <div className="text-xs text-[#7a5c5c]">{activeMission.title}</div>
                        </div>
                      </div>
                    )}
                    <button onClick={() => setActiveTab('life-admin')} className="flex items-center gap-2 text-sm text-[#3d2c2c] hover:text-[#e8917a] transition-colors">
                      <span className="text-[#e8917a]">→</span> Do Life Admin
                    </button>
                    <button onClick={() => setActiveTab('parking-lot')} className="flex items-center gap-2 text-sm text-[#3d2c2c] hover:text-[#e8917a] transition-colors">
                      <span className="text-[#e8917a]">→</span> Do New Idea (Parking Lot)
                    </button>
                  </div>
                </details>
              )}

              {/* FRIDAY — Reset Day */}
              {dayType === 'reset' && (
                <>
                  {/* Friday Admin / Bills Card */}
                  <div className={`rounded-2xl border transition-all ${checked('friday-admin') ? 'bg-[#edf7f0] border-[#a8d5b5] opacity-70' : 'bg-[#fff8ec] border-[#f0d9d0]'}`}>
                    <div className="px-4 py-3">
                      <div className="flex items-start gap-3">
                        <input type="checkbox" checked={checked('friday-admin')} onChange={() => toggle('friday-admin')}
                          className="w-4 h-4 mt-0.5 rounded border-[#f0d9d0] bg-white shrink-0 accent-[#e8917a]" />
                        <div className="flex-1 min-w-0">
                          <div className={`text-sm font-semibold ${checked('friday-admin') ? 'line-through text-[#b8958a]' : 'text-[#3d2c2c]'}`}>
                            {billsFriday ? 'Bills' : 'Friday Admin'}
                          </div>
                          {!billsFriday && (
                            <button onClick={() => setActiveTab('life-admin')} className="text-xs text-[#e8917a] hover:text-[#d4745d] transition-colors mt-0.5">Open Life Admin →</button>
                          )}
                        </div>
                        {/* Bill day toggle */}
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs text-[#b8958a]">Bills</span>
                          <button onClick={() => setBillsFriday(prev => !prev)}
                            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${billsFriday ? 'bg-[#e8917a]' : 'bg-[#f0d9d0]'}`}>
                            <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${billsFriday ? 'translate-x-[18px]' : 'translate-x-1'}`} />
                          </button>
                        </div>
                      </div>
                      {!checked('friday-admin') && renderTimer(`today-friday-admin-${todayNYKey}`, billsFriday ? 60 : 15)}
                    </div>
                    {/* Bills notes — only when billsFriday is on */}
                    {billsFriday && (
                      <div className="px-4 pb-3 border-t border-[#f0d9d0] pt-3 space-y-2">
                        {billNotes.sort((a, b) => a.sort_order - b.sort_order).map(note => (
                          <div key={note.id} className="flex items-center gap-2 group">
                            <input type="checkbox" checked={note.completed}
                              onChange={async () => {
                                const updated = { ...note, completed: !note.completed }
                                setBillNotes(prev => prev.map(n => n.id === note.id ? updated : n))
                                await supabase.from('bills_notes').update({ completed: !note.completed, updated_at: new Date().toISOString() }).eq('id', note.id)
                              }}
                              className="w-4 h-4 rounded border-[#f0d9d0] bg-white shrink-0 accent-[#e8917a]" />
                            {editingBillNote?.id === note.id ? (
                              <form onSubmit={async e => { e.preventDefault(); const u = { ...note, content: editingBillNote.content }; setBillNotes(prev => prev.map(n => n.id === note.id ? u : n)); await supabase.from('bills_notes').update({ content: editingBillNote.content, updated_at: new Date().toISOString() }).eq('id', note.id); setEditingBillNote(null) }} className="flex-1 flex gap-1">
                                <input autoFocus value={editingBillNote.content} onChange={e => setEditingBillNote({ ...editingBillNote, content: e.target.value })}
                                  className="flex-1 text-sm rounded-lg px-2 py-1 border border-[#f0d9d0] text-[#3d2c2c] bg-white outline-none" />
                                <button type="submit" className="text-xs text-[#4caf7d] font-medium px-1">Save</button>
                                <button type="button" onClick={() => setEditingBillNote(null)} className="text-xs text-[#b8958a]">✕</button>
                              </form>
                            ) : (
                              <>
                                <span className={`flex-1 text-sm ${note.completed ? 'line-through text-[#b8958a]' : 'text-[#3d2c2c]'}`}>{note.content}</span>
                                <button onClick={() => setEditingBillNote(note)} className="opacity-0 group-hover:opacity-100 text-xs text-[#b8958a] hover:text-[#3d2c2c] transition-all">✎</button>
                                <button onClick={async () => { setBillNotes(prev => prev.filter(n => n.id !== note.id)); await supabase.from('bills_notes').delete().eq('id', note.id) }}
                                  className="opacity-0 group-hover:opacity-100 text-xs text-[#b8958a] hover:text-red-400 transition-all">×</button>
                              </>
                            )}
                          </div>
                        ))}
                        {addingBillNote ? (
                          <form onSubmit={async e => { e.preventDefault(); if (!newBillNoteContent.trim()) return; const maxOrder = Math.max(0, ...billNotes.map(n => n.sort_order)); const { data } = await supabase.from('bills_notes').insert({ content: newBillNoteContent.trim(), sort_order: maxOrder + 1, completed: false }).select().single(); if (data) setBillNotes(prev => [...prev, data]); setNewBillNoteContent(''); setAddingBillNote(false) }} className="flex gap-1">
                            <input autoFocus value={newBillNoteContent} onChange={e => setNewBillNoteContent(e.target.value)}
                              placeholder="Add bill..." className="flex-1 text-sm rounded-lg px-2 py-1 border border-[#f0d9d0] text-[#3d2c2c] bg-white outline-none" />
                            <button type="submit" className="text-xs text-[#4caf7d] font-medium px-1">Add</button>
                            <button type="button" onClick={() => setAddingBillNote(false)} className="text-xs text-[#b8958a]">✕</button>
                          </form>
                        ) : (
                          <button onClick={() => setAddingBillNote(true)} className="text-xs text-[#e8917a] hover:text-[#d4745d] transition-colors">+ Add bill</button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Friday Reset — accordion */}
                  <details className={`rounded-2xl border overflow-hidden transition-all group ${checked('friday-reset') ? 'bg-[#edf7f0] border-[#a8d5b5]' : 'bg-[#fff8ec] border-[#f0d9d0]'}`}>
                    <summary className="list-none cursor-pointer px-4 py-3">
                      <div className="flex items-center gap-3">
                        <input type="checkbox" checked={checked('friday-reset')} onChange={e => { e.stopPropagation(); toggle('friday-reset') }}
                          className="w-4 h-4 rounded border-[#f0d9d0] bg-white shrink-0 accent-[#e8917a]" onClick={e => e.stopPropagation()} />
                        <div className="flex-1">
                          <div className={`text-sm font-semibold ${checked('friday-reset') ? 'line-through text-[#b8958a]' : 'text-[#3d2c2c]'}`}>Friday Reset</div>
                          <div className="text-xs text-[#7a5c5c]">Close week, assign next missions, prep Monday</div>
                        </div>
                        <span className="text-[#b8958a] text-xs group-open:rotate-90 transition-transform shrink-0">▸</span>
                      </div>
                      {!checked('friday-reset') && renderTimer(`today-friday-reset-${todayNYKey}`, 15)}
                    </summary>
                    <div className="px-4 pb-4 border-t border-[#f0d9d0] pt-3 space-y-4">
                      {/* Step 1: Review this week's missions */}
                      <div>
                        <div className="text-xs uppercase tracking-[0.15em] text-[#b8958a] mb-2">This week&apos;s missions</div>
                        {currentMissions.length === 0 && <div className="text-xs text-[#b8958a] italic">No missions were set this week.</div>}
                        {currentMissions.map(m => (
                          <div key={m.id} className="flex items-center gap-2 py-1.5 border-b border-[#f0d9d0] last:border-0">
                            <span className={`flex-1 text-sm ${m.completed ? 'text-[#4caf7d] line-through' : 'text-[#3d2c2c]'}`}>{m.title}</span>
                            <div className="flex gap-1 shrink-0">
                              {!m.completed && (
                                <>
                                  <button onClick={() => toggleMissionComplete(m)} className="text-xs bg-[#edf7f0] text-[#4caf7d] border border-[#a8d5b5] rounded-lg px-2 py-1">✓ Done</button>
                                  <button onClick={async () => { await rolloverMission(m, getNextWeekStart()) }} className="text-xs bg-[#fff8ec] text-[#b07d0a] border border-[#f0d9d0] rounded-lg px-2 py-1">→ Roll</button>
                                  <button onClick={() => deleteWeeklyMission(m.id)} className="text-xs bg-white text-red-400 border border-red-200 rounded-lg px-2 py-1">✕</button>
                                </>
                              )}
                              {m.completed && <span className="text-xs text-[#4caf7d] font-medium">Done ✓</span>}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Step 2: Pick next week's missions from Road Map */}
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <div className="text-xs uppercase tracking-[0.15em] text-[#b8958a]">Pick next week&apos;s missions</div>
                          <button onClick={() => setPickingNextMissions(p => !p)} className="text-xs text-[#e8917a] hover:text-[#d4745d] transition-colors">
                            {pickingNextMissions ? 'Done picking' : 'Pick missions →'}
                          </button>
                        </div>
                        {/* Show what's already assigned for next week */}
                        {(() => {
                          const nwMissions = weeklyMissions.filter(m => m.week_start === getNextWeekStart())
                          return nwMissions.length > 0 ? (
                            <div className="space-y-1 mb-2">
                              {nwMissions.map(m => (
                                <div key={m.id} className="flex items-center gap-2 text-sm bg-[#edf7f0] rounded-xl px-3 py-2">
                                  <span className="flex-1 text-[#2d6a4f]">{m.title}</span>
                                  <button onClick={() => deleteWeeklyMission(m.id)} className="text-xs text-[#b8958a] hover:text-red-400">×</button>
                                </div>
                              ))}
                            </div>
                          ) : <div className="text-xs text-[#b8958a] italic mb-2">No missions assigned for next week yet.</div>
                        })()}
                        {pickingNextMissions && (
                          <div className="space-y-2">
                            {/* Road Map action steps not yet completed */}
                            {roadmapTasks.filter(t => !t.completed).slice(0, 8).map(task => {
                              const dynPhase = roadmapPhases.find(p => p.sort_order === task.phase_index)
                              const dynMilestone = roadmapMilestones.find(m => m.phase_id === dynPhase?.id && m.sort_order === task.milestone_index)
                              const alreadyAssigned = weeklyMissions.some(m => m.week_start === getNextWeekStart() && m.roadmap_task_id === task.id)
                              return (
                                <div key={task.id} className={`flex items-center gap-2 rounded-xl px-3 py-2 border text-sm ${alreadyAssigned ? 'bg-[#edf7f0] border-[#a8d5b5]' : 'bg-white border-[#f0d9d0]'}`}>
                                  <div className="flex-1 min-w-0">
                                    <div className="text-[#3d2c2c] truncate">{task.title}</div>
                                    <div className="text-xs text-[#b8958a] truncate">{dynPhase?.name || ROADMAP_PHASES[task.phase_index]?.name} — {dynMilestone?.title || ROADMAP_PHASES[task.phase_index]?.milestones[task.milestone_index]}</div>
                                  </div>
                                  <button
                                    onClick={async () => {
                                      if (alreadyAssigned) {
                                        const existing = weeklyMissions.find(m => m.week_start === getNextWeekStart() && m.roadmap_task_id === task.id)
                                        if (existing) await deleteWeeklyMission(existing.id)
                                      } else {
                                        await addWeeklyMission(task.title, getNextWeekStart(), undefined, task.id)
                                      }
                                    }}
                                    className={`text-xs px-2 py-1 rounded-lg transition-colors shrink-0 ${alreadyAssigned ? 'bg-[#a8d5b5] text-[#2d6a4f]' : 'bg-[#e8917a] text-white hover:bg-[#d4745d]'}`}>
                                    {alreadyAssigned ? '✓ Added' : '+ Add'}
                                  </button>
                                </div>
                              )
                            })}
                            {/* Manual add */}
                            {addingMission ? (
                              <form onSubmit={async e => { e.preventDefault(); await addWeeklyMission(newMissionTitle, getNextWeekStart()); setNewMissionTitle(''); setAddingMission(false) }} className="flex gap-1">
                                <input autoFocus value={newMissionTitle} onChange={e => setNewMissionTitle(e.target.value)}
                                  placeholder="Custom mission..." className="flex-1 text-sm rounded-xl px-3 py-2 border border-[#f0d9d0] text-[#3d2c2c] bg-white outline-none" />
                                <button type="submit" className="text-xs bg-[#e8917a] text-white rounded-xl px-3">Add</button>
                                <button type="button" onClick={() => setAddingMission(false)} className="text-xs text-[#b8958a]">✕</button>
                              </form>
                            ) : (
                              <button onClick={() => setAddingMission(true)} className="text-xs text-[#b8958a] hover:text-[#e8917a] transition-colors">+ Add custom mission</button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Checklist items */}
                      <div>
                        <div className="text-xs uppercase tracking-[0.15em] text-[#b8958a] mb-2">Wrap up</div>
                        {[
                          'Open Road Map — confirm phase + milestone',
                          'Tidy Life Admin',
                          'Tidy Parking Lot — move or tag items',
                          'Confirm Monday is clear'
                        ].map((step, i) => {
                          const key = `friday-step-${i}`
                          const isChecked = checked(key)
                          return (
                            <div key={key} className={`flex items-start gap-3 py-1.5 text-sm ${isChecked ? 'opacity-50' : ''}`}>
                              <input type="checkbox" checked={isChecked} onChange={() => toggle(key)}
                                className="w-4 h-4 mt-0.5 rounded border-[#f0d9d0] bg-white accent-[#e8917a] shrink-0" />
                              <span className={isChecked ? 'line-through text-[#b8958a]' : 'text-[#3d2c2c]'}>{step}</span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  </details>
                </>
              )}

              {/* WEEKEND */}
              {dayType === 'weekend' && (
                <>
                  {weekendCardsLoading && (
                    <div className="rounded-2xl bg-[#fdf0ec] border border-[#f0d9d0] px-4 py-6 text-center">
                      <div className="text-sm text-[#b8958a] animate-pulse">Loading your weekend reflections...</div>
                    </div>
                  )}
                  {weekendCardsError && (
                    <div className="rounded-2xl bg-[#fdf0ec] border border-[#f0d9d0] px-4 py-4 text-center space-y-2">
                      <div className="text-sm text-[#b8958a]">Couldn&apos;t load weekend cards.</div>
                      <button onClick={() => { weekendCardsLoadedRef.current = false; setWeekendCards({ marriage: null, sons: null, healing: null, sports: null, gratitude: null }); fetchWeekendCards() }}
                        className="text-xs text-[#e8917a] hover:text-[#d4745d] border border-[#f0d9d0] rounded-full px-3 py-1">Try again</button>
                    </div>
                  )}
                  {!weekendCardsLoading && !weekendCardsError && (
                    <>
                      {/* Listen button */}
                      <div className="flex items-center justify-between px-1 mb-1">
                        <button
                          onClick={generateWeekendAudio}
                          disabled={weekendAudioLoading || !weekendCards.marriage}
                          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-semibold transition-all ${
                            weekendAudioLoading
                              ? 'bg-[#f0d9d0] text-[#b8958a] cursor-wait'
                              : weekendAudioPlaying
                              ? 'bg-[#edf7f0] border border-[#a8d5b5] text-[#2d6a4f]'
                              : 'bg-[#e8917a] text-white shadow-sm hover:bg-[#d4745d]'
                          }`}
                        >
                          {weekendAudioLoading ? (
                            <><span className="animate-pulse">◉</span> Generating audio...</>
                          ) : weekendAudioPlaying ? (
                            <><span>⏸</span> Pause</>
                          ) : weekendAudioUrl ? (
                            <><span>▶</span> Resume</>
                          ) : (
                            <><span>♪</span> Listen to my morning</>
                          )}
                        </button>
                        {weekendAudioError && <span className="text-xs text-red-400">Couldn&apos;t generate audio. Try again.</span>}
                      </div>

                      {/* Marriage */}
                      <EnoughItem
                        itemKey="weekend-marriage"
                        label={weekendCards.marriage?.phrase || 'Lead with love today'}
                        sub="Marriage · Tap to read more"
                        color="pink"
                        dropdownContent={weekendCards.marriage ? (
                          <p className="text-sm text-[#7a5c5c] leading-relaxed">{weekendCards.marriage.full}</p>
                        ) : undefined}
                      />

                      {/* Sons */}
                      <EnoughItem
                        itemKey="weekend-sons"
                        label={weekendCards.sons?.phrase || 'Meet them where they are'}
                        sub="Your boys · Tap to read more"
                        color="yellow"
                        dropdownContent={weekendCards.sons ? (
                          <p className="text-sm text-[#7a5c5c] leading-relaxed">{weekendCards.sons.full}</p>
                        ) : undefined}
                      />

                      {/* Healing */}
                      <EnoughItem
                        itemKey="weekend-healing"
                        label={weekendCards.healing?.phrase || 'One step toward healing'}
                        sub="For you · Tap to read more"
                        color="green"
                        dropdownContent={weekendCards.healing ? (
                          <p className="text-sm text-[#7a5c5c] leading-relaxed">{weekendCards.healing.full}</p>
                        ) : undefined}
                      />

                      {/* Sports Recap */}
                      <EnoughItem
                        itemKey="weekend-sports"
                        label="This week in sports"
                        sub="NBA · NFL · MLB · Tap to read"
                        color="yellow"
                        dropdownContent={weekendCards.sports ? (
                          <div className="text-sm text-[#7a5c5c] leading-relaxed whitespace-pre-wrap">{weekendCards.sports}</div>
                        ) : (
                          <p className="text-sm text-[#b8958a] italic">Loading sports recap...</p>
                        )}
                      />

                      {/* Gratitude */}
                      <EnoughItem
                        itemKey="weekend-gratitude"
                        label={weekendCards.gratitude?.phrase || 'Practice gratitude today'}
                        sub="Train your mind · Tap to read"
                        color="pink"
                        dropdownContent={weekendCards.gratitude ? (
                          <p className="text-sm text-[#7a5c5c] leading-relaxed">{weekendCards.gratitude.full}</p>
                        ) : undefined}
                      />
                    </>
                  )}
                </>
              )}

              {/* Notifications — GREEN — all day types */}
              {checked('notifications') ? (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#edf7f0] border border-[#a8d5b5] opacity-60">
                  <input type="checkbox" checked={true} onChange={() => toggle('notifications')} className="w-3.5 h-3.5 rounded border-[#a8d5b5] bg-white shrink-0 accent-[#4caf7d]" />
                  <span className="text-xs text-[#b8958a] line-through flex-1">15 min Notifications</span>
                  <span className="text-xs text-[#4caf7d]">✓</span>
                </div>
              ) : (
              <div className="rounded-2xl px-4 py-3 border bg-[#edf7f2] border-[#a8d5b5]">
                <div className="flex items-start gap-3">
                  <input type="checkbox" checked={false} onChange={() => toggle('notifications')}
                    className="w-4 h-4 mt-0.5 rounded border-[#a8d5b5] bg-white shrink-0 accent-[#4caf7d]" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-[#3d2c2c]">15 min Notifications</div>
                    <div className="text-xs text-[#7a5c5c] mt-0.5">Emails + sports chats + school apps/messages</div>
                  </div>
                </div>
                {renderTimer(`today-notifications-${todayNYKey}`, 15)}
              </div>
              )}

            </div>
          </div>

          {/* More for Today drawer */}
          <div className="mb-4"><MoreForTodayDrawer /></div>

          {/* Active Phase — auto-computed from Road Map */}
          {dayType !== 'weekend' && (
            <div className="bg-[#fff8ec] rounded-2xl px-4 py-3 mb-4 flex items-center justify-between gap-3 flex-wrap border border-[#f0d9d0]">
              <div>
                <div className="text-xs uppercase tracking-[0.2em] text-[#b8958a] mb-0.5">Active Phase</div>
                <div className="text-sm text-[#3d2c2c] font-semibold">{getCurrentPhase()}</div>
                {activeMission && <div className="text-xs text-[#e8917a] mt-0.5 font-medium">Now: {activeMission.title}</div>}
              </div>
              <button onClick={() => setActiveTab('roadmap')} className="text-xs text-[#e8917a] hover:text-[#d4745d] transition-colors shrink-0 font-medium">Road Map →</button>
            </div>
          )}

          {/* Today's Events */}
          <div>
            <div className="text-xs uppercase tracking-[0.2em] text-[#b8958a] mb-2">Today&apos;s Events</div>
            <div className="space-y-2">
              {todayEvents.length ? todayEvents.map(event => (
                <div key={event.id} className="bg-[#fff8ec] rounded-2xl p-3 border-l-4" style={{ borderLeftColor: getFolderColor(event.folder || 'PERSONAL') }}>
                  <div className="text-[#3d2c2c] font-medium text-sm">{event.title}</div>
                  <div className="text-xs text-[#7a5c5c]">{formatEventDate(event.date)}{event.time ? ` · ${toNYTimeDisplay(event.date + 'T' + event.time + ':00')}` : ''}</div>
                </div>
              )) : <div className="text-sm text-[#b8958a] italic">No time-specific events today.</div>}
            </div>
          </div>
        </div>
      </div>
    )
  }

  const renderWeekView = () => {
    const ws = getCurrentWeekStart()
    const currentMissions = getCurrentWeekMissions()
    const completedCount = currentMissions.filter(m => m.completed).length
    const topPriorityAdminItems = lifeAdminCards.filter(c => c.column_key === 'priority' && !c.completed)

    // Week events Mon-Sun
    const isSaturday = new Date().toLocaleDateString('en-US', { weekday: 'long', timeZone: 'America/New_York' }) === 'Saturday'
    const weekRef = isSaturday ? (() => { const d = new Date(); d.setDate(d.getDate() + 7); return d })() : new Date()
    const { dates: weekDates, weekRange: wr } = getWeekDates(weekRef)
    const todayStr = getTodayNY()
    const weekEvents = events.filter(e => {
      const d = weekDates.map(wd => wd.toLocaleDateString('en-CA', { timeZone: 'America/New_York' }))
      return d.includes(e.date) && e.date >= todayStr
    }).sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''))

    const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

    return (
      <div className="space-y-4 pb-24 md:pb-6">
        {/* Header */}
        <div className="bg-[#fffdf9] rounded-3xl p-5 md:p-6 border border-[#f0d9d0]">
          <div className="text-xs uppercase tracking-[0.28em] text-[#b8958a] mb-1">This Week</div>
          <h2 className="text-2xl font-semibold text-[#3d2c2c]">If I get these done, I did enough.</h2>
          <p className="text-sm text-[#7a5c5c] mt-1">{wr}</p>
          {isSaturday && <p className="text-xs text-[#b8958a] mt-0.5">Previewing next week — plan ahead</p>}
          <div className="mt-3">
            <div className="flex items-center justify-between text-xs text-[#b8958a] mb-1">
              <span>Weekly progress</span><span>{completedCount}/{currentMissions.length || 0}</span>
            </div>
            <div className="w-full h-2 rounded-full bg-[#f0d9d0] overflow-hidden">
              <div className="h-full bg-[#4caf7d] transition-all duration-500 rounded-full" style={{ width: currentMissions.length > 0 ? `${(completedCount / currentMissions.length) * 100}%` : '0%' }} />
            </div>
          </div>
        </div>

        {/* Active Phase */}
        <div className="bg-[#fff8ec] rounded-2xl px-4 py-3 border border-[#f0d9d0] flex items-center justify-between gap-3">
          <div>
            <div className="text-xs uppercase tracking-[0.2em] text-[#b8958a] mb-0.5">Active Phase</div>
            <div className="text-sm text-[#3d2c2c] font-semibold">{getCurrentPhase()}</div>
            {nextRoadmapTask && <div className="text-xs text-[#e8917a] mt-0.5">Next task: {nextRoadmapTask.title}</div>}
          </div>
          <button onClick={() => setActiveTab('roadmap')} className="text-xs text-[#e8917a] hover:text-[#d4745d] shrink-0 font-medium">Road Map →</button>
        </div>

        {/* Weekly Missions */}
        <div className="bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0]">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm font-semibold text-[#3d2c2c]">This Week&apos;s Missions</div>
            <button onClick={() => setAddingMission(true)} className="text-xs text-[#e8917a] hover:text-[#d4745d] transition-colors">+ Add mission</button>
          </div>
          <div className="space-y-2">
            {currentMissions.length === 0 && !addingMission && (
              <div className="text-sm text-[#b8958a] italic py-2">No missions set yet. Add one below or assign from Road Map.</div>
            )}
            {currentMissions.map((m, idx) => (
              <div key={m.id} className={`flex items-center gap-3 rounded-2xl px-4 py-3 border transition-all ${m.completed ? 'bg-[#edf7f0] border-[#a8d5b5]' : 'bg-[#fdf0ec] border-[#f0d9d0]'}`}>
                <input type="checkbox" checked={m.completed} onChange={() => toggleMissionComplete(m)}
                  className="w-4 h-4 rounded border-[#f0d9d0] bg-white shrink-0 accent-[#4caf7d]" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-[#b8958a] mb-0.5">Mission {idx + 1}</div>
                  <div className={`text-sm font-medium ${m.completed ? 'line-through text-[#b8958a]' : 'text-[#3d2c2c]'}`}>{m.title}</div>
                  {m.rolled_over && <div className="text-xs text-[#b07d0a] mt-0.5">Rolled over from last week</div>}
                </div>
                <button onClick={() => deleteWeeklyMission(m.id)} className="text-[#b8958a] hover:text-red-400 text-sm shrink-0 transition-colors">×</button>
              </div>
            ))}
            {addingMission && (
              <div className="space-y-2">
                <form onSubmit={async e => { e.preventDefault(); await addWeeklyMission(newMissionTitle, ws); setNewMissionTitle(''); setAddingMission(false) }} className="flex gap-2">
                  <input autoFocus value={newMissionTitle} onChange={e => setNewMissionTitle(e.target.value)}
                    placeholder="Mission title..." className="flex-1 text-sm rounded-xl px-3 py-2 border border-[#f0d9d0] text-[#3d2c2c] bg-white outline-none focus:border-[#e8917a]" />
                  <button type="submit" className="bg-[#e8917a] text-white text-sm rounded-xl px-3 hover:bg-[#d4745d] transition-colors">Add</button>
                  <button type="button" onClick={() => setAddingMission(false)} className="text-[#b8958a] text-sm px-2">✕</button>
                </form>
                {/* Quick-pick from Road Map */}
                <div className="text-xs text-[#b8958a] mb-1">Or pick from Road Map:</div>
                <div className="space-y-1 max-h-48 overflow-y-auto">
                  {roadmapTasks.filter(t => !t.completed).slice(0, 6).map(task => (
                    <button key={task.id} onClick={async () => { await addWeeklyMission(task.title, ws, undefined, task.id); setAddingMission(false) }}
                      className="w-full text-left text-xs bg-[#fdf0ec] hover:bg-[#f0d9d0] text-[#3d2c2c] rounded-xl px-3 py-2 transition-colors border border-[#f0d9d0]">
                      {task.title}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Life Admin Top Priority */}
        {topPriorityAdminItems.length > 0 && (
          <div className="bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0]">
            <div className="flex items-center justify-between mb-3">
              <div className="text-sm font-semibold text-[#3d2c2c]">Life Admin — Top Priority</div>
              <button onClick={() => setActiveTab('life-admin')} className="text-xs text-[#e8917a] hover:text-[#d4745d] transition-colors">View all →</button>
            </div>
            <div className="space-y-2">
              {topPriorityAdminItems.slice(0, 5).map(card => (
                <div key={card.id} className={`flex items-center gap-3 rounded-2xl px-4 py-3 border transition-all ${card.completed ? 'bg-[#edf7f0] border-[#a8d5b5] opacity-60' : 'bg-[#fdf0ec] border-[#f0d9d0]'}`}>
                  <input type="checkbox" checked={card.completed}
                    onChange={async () => {
                      const updated = { ...card, completed: !card.completed, column_key: !card.completed ? 'done' as const : 'priority' as const, updated_at: new Date().toISOString() }
                      setLifeAdminCards(prev => prev.map(c => c.id === card.id ? updated : c))
                      await supabase.from('life_admin_cards').update({ completed: !card.completed, column_key: !card.completed ? 'done' : 'priority', updated_at: new Date().toISOString() }).eq('id', card.id)
                    }}
                    className="w-4 h-4 rounded border-[#f0d9d0] bg-white shrink-0 accent-[#4caf7d]" />
                  <div className="flex-1 min-w-0">
                    <div className={`text-sm font-medium ${card.completed ? 'line-through text-[#b8958a]' : 'text-[#3d2c2c]'}`}>{card.title}</div>
                    {card.notes && <div className="text-xs text-[#7a5c5c] truncate mt-0.5">{card.notes}</div>}
                  </div>
                  <button onClick={() => { setActiveTab('life-admin'); setEditingLifeCard(card) }} className="text-xs text-[#b8958a] hover:text-[#3d2c2c] transition-colors shrink-0">✎</button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* This Week's Events */}
        <div className="bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0]">
          <div className="text-sm font-semibold text-[#3d2c2c] mb-3">This Week&apos;s Events</div>
          {weekEvents.length === 0 && <div className="text-sm text-[#b8958a] italic">No events this week.</div>}
          {weekDates.map((date, di) => {
            const dateStr = date.toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
            if (dateStr < todayStr) return null
            const dayEvents = weekEvents.filter(e => e.date === dateStr)
            const isToday = dateStr === todayStr
            return (
              <div key={dateStr} className="mb-3 last:mb-0">
                <div className={`text-xs font-semibold mb-1.5 ${isToday ? 'text-[#e8917a]' : 'text-[#b8958a]'}`}>
                  {DAY_NAMES[di]} {date.getDate()} {isToday ? '· Today' : ''}
                </div>
                {dayEvents.length === 0 ? (
                  <div className="text-xs text-[#b8958a] italic ml-1">—</div>
                ) : dayEvents.map(event => (
                  <div key={event.id} className="bg-[#fff8ec] rounded-xl px-3 py-2 mb-1 border-l-4" style={{ borderLeftColor: getFolderColor(event.folder || 'PERSONAL') }}>
                    <div className="text-sm text-[#3d2c2c] font-medium">{event.title}</div>
                    {event.time && <div className="text-xs text-[#7a5c5c]">{toNYTimeDisplay(event.date + 'T' + event.time + ':00')}</div>}
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  const renderRoadMapView = () => {
  const totalMilestones = roadmapMilestones.length
  const completedMilestones = roadmapMilestones.filter(m => {
    return !!phaseProgress[m.id.toString()] || !!phaseProgress[`${roadmapPhases.find(p => p.id === m.phase_id)?.sort_order ?? 99}-${m.sort_order}`]
  }).length
  const overallPct = totalMilestones > 0 ? Math.round((completedMilestones / totalMilestones) * 100) : 0

  const getMilestonesForPhase = (phaseId: number) =>
    roadmapMilestones.filter(m => m.phase_id === phaseId).sort((a, b) => a.sort_order - b.sort_order)

  const getTasksForMilestone = (phaseId: number, milestoneId: number) => {
    // Primary: use stable milestone_id FK (set on all new tasks)
    const byStableId = roadmapTasks.filter(t => t.milestone_id === milestoneId)
    if (byStableId.length > 0) return byStableId.sort((a, b) => a.sort_order - b.sort_order)
    // Legacy fallback: tasks without milestone_id use positional phase_index/milestone_index
    const sortedPhases = [...roadmapPhases].sort((a, b) => a.sort_order - b.sort_order)
    const phaseIdx = sortedPhases.findIndex(p => p.id === phaseId)
    const milestonesForPhase = roadmapMilestones.filter(m => m.phase_id === phaseId).sort((a, b) => a.sort_order - b.sort_order)
    const milestoneIdx = milestonesForPhase.findIndex(m => m.id === milestoneId)
    if (phaseIdx === -1 || milestoneIdx === -1) return []
    return roadmapTasks.filter(t =>
      t.milestone_id === null && t.phase_index === phaseIdx && t.milestone_index === milestoneIdx
    ).sort((a, b) => a.sort_order - b.sort_order)
  }

  const isMilestoneDone = (milestone: RoadmapMilestone, phaseOrderIndex: number) => {
    // Primary: stable milestone ID key
    if (phaseProgress[milestone.id.toString()] !== undefined) {
      return !!phaseProgress[milestone.id.toString()]
    }
    // Legacy fallback only if no ID key exists yet (migrates old data on first toggle)
    return !!phaseProgress[`${phaseOrderIndex}-${milestone.sort_order}`]
  }

  const toggleMilestone = (milestone: RoadmapMilestone, phaseOrderIndex: number) => {
    const currentlyDone = isMilestoneDone(milestone, phaseOrderIndex)
    const legacyKey = `${phaseOrderIndex}-${milestone.sort_order}`
    setPhaseProgress(prev => {
      const next = { ...prev, [milestone.id.toString()]: !currentlyDone }
      // Remove legacy positional key to prevent it from ghosting on other phases
      delete next[legacyKey]
      return next
    })
  }

  // Phase CRUD
  const addPhase = async () => {
    if (!newPhaseName.trim()) return
    const sortOrder = roadmapPhases.length
    const { data } = await supabase.from('roadmap_phases').insert({ name: newPhaseName.trim(), goal: newPhaseGoal.trim(), sort_order: sortOrder }).select().single()
    if (data) setRoadmapPhases(prev => [...prev, data])
    setNewPhaseName('')
    setNewPhaseGoal('')
    setAddingPhase(false)
  }

  const updatePhase = async (id: number) => {
    if (!editingPhaseValue.trim()) return
    setRoadmapPhases(prev => prev.map(p => p.id === id ? { ...p, name: editingPhaseValue.trim(), goal: editingPhaseGoal.trim() } : p))
    await supabase.from('roadmap_phases').update({ name: editingPhaseValue.trim(), goal: editingPhaseGoal.trim(), updated_at: new Date().toISOString() }).eq('id', id)
    setEditingPhaseId(null)
  }

  const deletePhase = async (id: number) => {
    setRoadmapPhases(prev => prev.filter(p => p.id !== id))
    setRoadmapMilestones(prev => prev.filter(m => m.phase_id !== id))
    await supabase.from('roadmap_phases').delete().eq('id', id)
  }

  // Milestone CRUD
  const addMilestone = async (phaseId: number) => {
    if (!newMilestoneTitle.trim()) return
    const existing = getMilestonesForPhase(phaseId)
    const sortOrder = existing.length
    const { data } = await supabase.from('roadmap_milestones').insert({ phase_id: phaseId, title: newMilestoneTitle.trim(), completed: false, sort_order: sortOrder }).select().single()
    if (data) setRoadmapMilestones(prev => [...prev, data])
    setNewMilestoneTitle('')
    setAddingMilestoneForPhase(null)
  }

  const updateMilestone = async (id: number) => {
    if (!editingMilestoneValue.trim()) return
    setRoadmapMilestones(prev => prev.map(m => m.id === id ? { ...m, title: editingMilestoneValue.trim() } : m))
    await supabase.from('roadmap_milestones').update({ title: editingMilestoneValue.trim(), updated_at: new Date().toISOString() }).eq('id', id)
    setEditingMilestoneId(null)
  }

  const deleteMilestone = async (id: number) => {
    setRoadmapMilestones(prev => prev.filter(m => m.id !== id))
    await supabase.from('roadmap_milestones').delete().eq('id', id)
  }

  // Roadmap task CRUD (reuse existing functions from outer scope)
  const toggleRoadmapTask = async (task: RoadmapTask) => {
    const updated = !task.completed
    setRoadmapTasks(prev => prev.map(t => t.id === task.id ? { ...t, completed: updated } : t))
    await supabase.from('roadmap_tasks').update({ completed: updated, updated_at: new Date().toISOString() }).eq('id', task.id)
  }

  const addRoadmapTask = async (phaseOrderIndex: number, milestoneOrderIndex: number, milestoneId: number) => {
    if (!newRoadmapTaskTitle.trim()) return
    // Use stable milestone_id; keep phase_index/milestone_index for legacy compat
    const existing = getTasksForMilestone(
      roadmapPhases.find(p => [...roadmapPhases].sort((a,b)=>a.sort_order-b.sort_order)[phaseOrderIndex]?.id === p.id)?.id ?? 0,
      milestoneId
    )
    const sortOrder = existing.length
    const { data } = await supabase.from('roadmap_tasks').insert({
      phase_index: phaseOrderIndex,
      milestone_index: milestoneOrderIndex,
      milestone_id: milestoneId,
      title: newRoadmapTaskTitle.trim(),
      sort_order: sortOrder,
      completed: false
    }).select().single()
    if (data) setRoadmapTasks(prev => [...prev, data])
    setNewRoadmapTaskTitle('')
    setAddingRoadmapTask(null)
  }

  const deleteRoadmapTask = async (id: number) => {
    setRoadmapTasks(prev => prev.filter(t => t.id !== id))
    await supabase.from('roadmap_tasks').delete().eq('id', id)
  }

  const editRoadmapTask = async (task: RoadmapTask, newTitle: string) => {
    if (!newTitle.trim()) return
    setRoadmapTasks(prev => prev.map(t => t.id === task.id ? { ...t, title: newTitle.trim() } : t))
    await supabase.from('roadmap_tasks').update({ title: newTitle.trim(), updated_at: new Date().toISOString() }).eq('id', task.id)
    setEditingRoadmapTask(null)
  }

  const moveRoadmapTaskUp = async (tasks: RoadmapTask[], index: number) => {
    if (index === 0) return
    const a = tasks[index], b = tasks[index - 1]
    const newTasks = roadmapTasks.map(t => {
      if (t.id === a.id) return { ...t, sort_order: b.sort_order }
      if (t.id === b.id) return { ...t, sort_order: a.sort_order }
      return t
    })
    setRoadmapTasks(newTasks)
    await Promise.all([
      supabase.from('roadmap_tasks').update({ sort_order: b.sort_order }).eq('id', a.id),
      supabase.from('roadmap_tasks').update({ sort_order: a.sort_order }).eq('id', b.id)
    ])
  }

  const moveRoadmapTaskDown = async (tasks: RoadmapTask[], index: number) => {
    if (index === tasks.length - 1) return
    const a = tasks[index], b = tasks[index + 1]
    const newTasks = roadmapTasks.map(t => {
      if (t.id === a.id) return { ...t, sort_order: b.sort_order }
      if (t.id === b.id) return { ...t, sort_order: a.sort_order }
      return t
    })
    setRoadmapTasks(newTasks)
    await Promise.all([
      supabase.from('roadmap_tasks').update({ sort_order: b.sort_order }).eq('id', a.id),
      supabase.from('roadmap_tasks').update({ sort_order: a.sort_order }).eq('id', b.id)
    ])
  }

  // Prompt library CRUD
  const addPrompt = async () => {
    if (!newPromptTitle.trim()) return
    const sortOrder = promptCards.length
    const { data } = await supabase.from('prompt_library').insert({ title: newPromptTitle.trim(), prompt: newPromptText.trim(), sort_order: sortOrder }).select().single()
    if (data) setPromptCards(prev => [...prev, data])
    setNewPromptTitle('')
    setNewPromptText('')
    setAddingPrompt(false)
  }

  const updatePrompt = async (id: number) => {
    setPromptCards(prev => prev.map(p => p.id === id ? { ...p, title: editingPromptTitle, prompt: editingPromptText } : p))
    await supabase.from('prompt_library').update({ title: editingPromptTitle, prompt: editingPromptText, updated_at: new Date().toISOString() }).eq('id', id)
    setEditingPromptId(null)
  }

  const deletePrompt = async (id: number) => {
    setPromptCards(prev => prev.filter(p => p.id !== id))
    await supabase.from('prompt_library').delete().eq('id', id)
  }

  const copyPrompt = (text: string) => {
    navigator.clipboard.writeText(text).catch(() => {})
  }

  return (
    <div className="space-y-4 pb-24 md:pb-6">
      {/* Header */}
      <div className="bg-[#fffdf9] rounded-3xl p-5 md:p-6 border border-[#f0d9d0]">
        <div className="text-xs uppercase tracking-[0.28em] text-[#b8958a] mb-2">SteeleBroz Phase Map</div>
        <h2 className="text-2xl font-semibold text-[#3d2c2c]">Strategic view</h2>
        <p className="text-sm text-[#7a5c5c] mt-1">Tap a milestone to mark complete. Expand to add action steps.</p>
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs text-[#b8958a] mb-1">
            <span>Overall progress</span><span>{completedMilestones} / {totalMilestones} milestones</span>
          </div>
          <div className="w-full h-2 rounded-full bg-[#f0d9d0] overflow-hidden">
            <div className="h-full bg-[#4caf7d] transition-all duration-500 rounded-full" style={{ width: `${overallPct}%` }} />
          </div>
        </div>
      </div>

      {/* Phases */}
      <div className="grid gap-4">
        {roadmapPhases.sort((a, b) => a.sort_order - b.sort_order).map((phase, phaseOrderIndex) => {
          const milestones = getMilestonesForPhase(phase.id)
          const phaseCompleted = milestones.filter(m => isMilestoneDone(m, phaseOrderIndex)).length
          const phasePct = milestones.length > 0 ? Math.round((phaseCompleted / milestones.length) * 100) : 0
          const isEditingThisPhase = editingPhaseId === phase.id

          return (
            <div key={phase.id} className="bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0]">
              {/* Phase header */}
              <div className="flex items-start gap-3 mb-2">
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <div className="w-8 h-8 rounded-full bg-[#fdf0ec] text-[#e8917a] border border-[#f0d9d0] flex items-center justify-center text-sm font-bold">{phaseOrderIndex + 1}</div>
                  <button onClick={async () => {
                    const sorted = [...roadmapPhases].sort((a,b) => a.sort_order - b.sort_order)
                    if (phaseOrderIndex === 0) return
                    const prev = sorted[phaseOrderIndex - 1]
                    const prevIdx = phaseOrderIndex - 1
                    const curIdx = phaseOrderIndex
                    // Swap sort_orders on phases only — new tasks use milestone_id (stable)
                    setRoadmapPhases(ps => ps.map(p => p.id === phase.id ? {...p, sort_order: prev.sort_order} : p.id === prev.id ? {...p, sort_order: phase.sort_order} : p))
                    // For legacy tasks (milestone_id IS NULL): update phase_index using task IDs to avoid race
                    const curPhaseLegacyIds = roadmapTasks.filter(t => t.milestone_id === null && t.phase_index === curIdx).map(t => t.id)
                    const prevPhaseLegacyIds = roadmapTasks.filter(t => t.milestone_id === null && t.phase_index === prevIdx).map(t => t.id)
                    setRoadmapTasks(ts => ts.map(t => {
                      if (t.milestone_id !== null) return t
                      if (t.phase_index === curIdx) return {...t, phase_index: prevIdx}
                      if (t.phase_index === prevIdx) return {...t, phase_index: curIdx}
                      return t
                    }))
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    const dbOps: any[] = [
                      supabase.from('roadmap_phases').update({sort_order: prev.sort_order}).eq('id', phase.id),
                      supabase.from('roadmap_phases').update({sort_order: phase.sort_order}).eq('id', prev.id),
                    ]
                    if (curPhaseLegacyIds.length > 0) dbOps.push(supabase.from('roadmap_tasks').update({phase_index: prevIdx}).in('id', curPhaseLegacyIds))
                    if (prevPhaseLegacyIds.length > 0) dbOps.push(supabase.from('roadmap_tasks').update({phase_index: curIdx}).in('id', prevPhaseLegacyIds))
                    await Promise.all(dbOps)
                  }} disabled={phaseOrderIndex === 0} className="text-[10px] text-[#b8958a] hover:text-[#e8917a] disabled:opacity-20 transition-colors leading-none">▲</button>
                  <button onClick={async () => {
                    const sorted = [...roadmapPhases].sort((a,b) => a.sort_order - b.sort_order)
                    if (phaseOrderIndex === sorted.length - 1) return
                    const next = sorted[phaseOrderIndex + 1]
                    const nextIdx = phaseOrderIndex + 1
                    const curIdx = phaseOrderIndex
                    setRoadmapPhases(ps => ps.map(p => p.id === phase.id ? {...p, sort_order: next.sort_order} : p.id === next.id ? {...p, sort_order: phase.sort_order} : p))
                    const curPhaseLegacyIds = roadmapTasks.filter(t => t.milestone_id === null && t.phase_index === curIdx).map(t => t.id)
                    const nextPhaseLegacyIds = roadmapTasks.filter(t => t.milestone_id === null && t.phase_index === nextIdx).map(t => t.id)
                    setRoadmapTasks(ts => ts.map(t => {
                      if (t.milestone_id !== null) return t
                      if (t.phase_index === curIdx) return {...t, phase_index: nextIdx}
                      if (t.phase_index === nextIdx) return {...t, phase_index: curIdx}
                      return t
                    }))
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    const dbOps2: any[] = [
                      supabase.from('roadmap_phases').update({sort_order: next.sort_order}).eq('id', phase.id),
                      supabase.from('roadmap_phases').update({sort_order: phase.sort_order}).eq('id', next.id),
                    ]
                    if (curPhaseLegacyIds.length > 0) dbOps2.push(supabase.from('roadmap_tasks').update({phase_index: nextIdx}).in('id', curPhaseLegacyIds))
                    if (nextPhaseLegacyIds.length > 0) dbOps2.push(supabase.from('roadmap_tasks').update({phase_index: curIdx}).in('id', nextPhaseLegacyIds))
                    await Promise.all(dbOps2)
                  }} disabled={phaseOrderIndex === roadmapPhases.length - 1} className="text-[10px] text-[#b8958a] hover:text-[#e8917a] disabled:opacity-20 transition-colors leading-none">▼</button>
                </div>
                <div className="flex-1 min-w-0">
                  {isEditingThisPhase ? (
                    <div className="space-y-2">
                      <input autoFocus value={editingPhaseValue} onChange={e => setEditingPhaseValue(e.target.value)}
                        className="w-full text-base font-semibold rounded-xl px-3 py-1.5 border border-[#f0d9d0] text-[#3d2c2c] bg-white outline-none focus:border-[#e8917a]" />
                      <input value={editingPhaseGoal} onChange={e => setEditingPhaseGoal(e.target.value)}
                        placeholder="Goal description..."
                        className="w-full text-sm rounded-xl px-3 py-1.5 border border-[#f0d9d0] text-[#7a5c5c] bg-white outline-none focus:border-[#e8917a]" />
                      <div className="flex gap-2">
                        <button onClick={() => updatePhase(phase.id)} className="text-xs bg-[#e8917a] text-white rounded-xl px-3 py-1.5 hover:bg-[#d4745d]">Save</button>
                        <button onClick={() => setEditingPhaseId(null)} className="text-xs text-[#b8958a] px-2">Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-[#3d2c2c]">{phase.name}</h3>
                        <button onClick={() => { setEditingPhaseId(phase.id); setEditingPhaseValue(phase.name); setEditingPhaseGoal(phase.goal) }}
                          className="text-[#b8958a] hover:text-[#e8917a] text-xs transition-colors shrink-0">✎</button>
                        <button onClick={() => deletePhase(phase.id)}
                          className="text-[#b8958a] hover:text-red-400 text-xs transition-colors shrink-0 ml-1">×</button>
                      </div>
                      {phase.goal && <p className="text-sm text-[#7a5c5c] mt-0.5">{phase.goal}</p>}
                    </>
                  )}
                </div>
              </div>

              {/* Phase progress bar */}
              {!isEditingThisPhase && (
                <div className="mb-3">
                  <div className="flex items-center justify-between text-xs text-[#b8958a] mb-1">
                    <span>Phase progress</span><span>{phaseCompleted}/{milestones.length}</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#f0d9d0] overflow-hidden">
                    <div className="h-full bg-[#f6c94e] transition-all duration-500 rounded-full" style={{ width: `${phasePct}%` }} />
                  </div>
                </div>
              )}

              {/* Milestones */}
              {!isEditingThisPhase && (
                <div className="space-y-2">
                  {milestones.length === 0 && (
                    <div className="text-xs text-[#b8958a] italic pl-1 pb-1">No milestones yet.</div>
                  )}
                  {milestones.map((milestone, milestoneOrderIndex) => {
                    const mDone = isMilestoneDone(milestone, phaseOrderIndex)
                    const milestoneTasks = getTasksForMilestone(phase.id, milestone.id)
                    const completedTasks = milestoneTasks.filter(t => t.completed).length
                    const isAddingHere = addingRoadmapTask?.phaseIndex === phaseOrderIndex && addingRoadmapTask?.milestoneIndex === milestoneOrderIndex
                    const isEditingThisMilestone = editingMilestoneId === milestone.id

                    return (
                      <details key={milestone.id} className={`rounded-2xl overflow-hidden border transition-all ${mDone ? 'border-[#a8d5b5] bg-[#edf7f0]' : 'border-[#f0d9d0] bg-[#fdf0ec]'}`}>
                        <summary className="list-none cursor-pointer px-4 py-3 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-3 flex-1 min-w-0">
                            <button onClick={(e) => { e.preventDefault(); toggleMilestone(milestone, phaseOrderIndex) }}
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${mDone ? 'bg-[#4caf7d] border-[#4caf7d]' : 'bg-white border-[#f0d9d0]'}`}>
                              {mDone && <span className="text-white text-xs">✓</span>}
                            </button>
                            {isEditingThisMilestone ? (
                              <form onSubmit={async e => { e.preventDefault(); await updateMilestone(milestone.id) }} className="flex-1 flex gap-1" onClick={e => e.stopPropagation()}>
                                <input autoFocus value={editingMilestoneValue} onChange={e => setEditingMilestoneValue(e.target.value)}
                                  className="flex-1 text-sm rounded-lg px-2 py-0.5 border border-[#f0d9d0] text-[#3d2c2c] bg-white outline-none focus:border-[#e8917a]" />
                                <button type="submit" className="text-xs text-[#4caf7d] font-medium px-1">Save</button>
                                <button type="button" onClick={e => { e.stopPropagation(); setEditingMilestoneId(null) }} className="text-xs text-[#b8958a]">✕</button>
                              </form>
                            ) : (
                              <div className="flex items-center gap-1 flex-1 min-w-0">
                                <span className={`text-sm font-medium truncate ${mDone ? 'line-through text-[#b8958a]' : 'text-[#3d2c2c]'}`}>{milestone.title}</span>
                                <button onClick={e => { e.preventDefault(); e.stopPropagation(); setEditingMilestoneId(milestone.id); setEditingMilestoneValue(milestone.title) }}
                                  className="text-[10px] text-[#b8958a] hover:text-[#e8917a] shrink-0 transition-colors">✎</button>
                                <button onClick={e => { e.preventDefault(); e.stopPropagation(); deleteMilestone(milestone.id) }}
                                  className="text-[10px] text-[#b8958a] hover:text-red-400 shrink-0 transition-colors">×</button>
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {milestoneTasks.length > 0 && <span className="text-xs text-[#b8958a]">{completedTasks}/{milestoneTasks.length}</span>}
                            {/* Milestone reorder arrows */}
                            <div className="flex flex-col gap-0" onClick={e => e.preventDefault()}>
                              <button onClick={async e => {
                                e.preventDefault(); e.stopPropagation()
                                if (milestoneOrderIndex === 0) return
                                const prev = milestones[milestoneOrderIndex - 1]
                                setRoadmapMilestones(ms => ms.map(m =>
                                  m.id === milestone.id ? {...m, sort_order: prev.sort_order}
                                  : m.id === prev.id ? {...m, sort_order: milestone.sort_order}
                                  : m
                                ))
                                await Promise.all([
                                  supabase.from('roadmap_milestones').update({sort_order: prev.sort_order}).eq('id', milestone.id),
                                  supabase.from('roadmap_milestones').update({sort_order: milestone.sort_order}).eq('id', prev.id)
                                ])
                              }} disabled={milestoneOrderIndex === 0}
                                className="text-[9px] text-[#b8958a] hover:text-[#e8917a] disabled:opacity-20 leading-none px-0.5">▲</button>
                              <button onClick={async e => {
                                e.preventDefault(); e.stopPropagation()
                                if (milestoneOrderIndex === milestones.length - 1) return
                                const next = milestones[milestoneOrderIndex + 1]
                                setRoadmapMilestones(ms => ms.map(m =>
                                  m.id === milestone.id ? {...m, sort_order: next.sort_order}
                                  : m.id === next.id ? {...m, sort_order: milestone.sort_order}
                                  : m
                                ))
                                await Promise.all([
                                  supabase.from('roadmap_milestones').update({sort_order: next.sort_order}).eq('id', milestone.id),
                                  supabase.from('roadmap_milestones').update({sort_order: milestone.sort_order}).eq('id', next.id)
                                ])
                              }} disabled={milestoneOrderIndex === milestones.length - 1}
                                className="text-[9px] text-[#b8958a] hover:text-[#e8917a] disabled:opacity-20 leading-none px-0.5">▼</button>
                            </div>
                            <span className="text-[#b8958a] text-xs">▸</span>
                          </div>
                        </summary>
                        <div className="px-4 pb-4 border-t border-[#f0d9d0] pt-3 space-y-2">
                          {milestoneTasks.map((task, ti) => (
                            <div key={task.id} className={`flex items-center gap-2 text-sm rounded-xl px-3 py-2 group ${task.completed ? 'bg-[#edf7f0] opacity-60' : 'bg-white border border-[#f0d9d0]'}`}>
                              <div className="flex flex-col gap-0.5 shrink-0">
                                <button onClick={() => moveRoadmapTaskUp(milestoneTasks, ti)} disabled={ti === 0}
                                  className="text-[10px] text-[#b8958a] hover:text-[#3d2c2c] disabled:opacity-20 leading-none">▲</button>
                                <button onClick={() => moveRoadmapTaskDown(milestoneTasks, ti)} disabled={ti === milestoneTasks.length - 1}
                                  className="text-[10px] text-[#b8958a] hover:text-[#3d2c2c] disabled:opacity-20 leading-none">▼</button>
                              </div>
                              <span className="text-xs text-[#b8958a] w-4 shrink-0">{ti + 1}.</span>
                              <input type="checkbox" checked={task.completed} onChange={() => toggleRoadmapTask(task)}
                                className="w-4 h-4 rounded border-[#f0d9d0] bg-white accent-[#4caf7d] shrink-0" />
                              {editingRoadmapTask?.id === task.id ? (
                                <form onSubmit={async e => { e.preventDefault(); await editRoadmapTask(task, editingRoadmapTask!.title) }} className="flex-1 flex gap-1">
                                  <input autoFocus value={editingRoadmapTask!.title}
                                    onChange={e => setEditingRoadmapTask({ ...editingRoadmapTask!, title: e.target.value })}
                                    className="flex-1 text-sm rounded-lg px-2 py-0.5 border border-[#f0d9d0] text-[#3d2c2c] bg-white outline-none focus:border-[#e8917a]" />
                                  <button type="submit" className="text-xs text-[#4caf7d] font-medium px-1">Save</button>
                                  <button type="button" onClick={() => setEditingRoadmapTask(null)} className="text-xs text-[#b8958a]">✕</button>
                                </form>
                              ) : (
                                <span className={`flex-1 min-w-0 truncate ${task.completed ? 'line-through text-[#b8958a]' : 'text-[#3d2c2c]'}`}>{task.title}</span>
                              )}
                              {!task.completed && editingRoadmapTask?.id !== task.id && (
                                <>
                                  <button onClick={() => setEditingRoadmapTask(task)}
                                    className="opacity-0 group-hover:opacity-100 text-xs text-[#b8958a] hover:text-[#3d2c2c] transition-all shrink-0">✎</button>
                                  {pickingMissionSlot === task.id ? (
                                    <div className="flex gap-1 shrink-0">
                                      {[['1','M1'],['2','M2'],['3','Bonus']].map(([slot, label]) => (
                                        <button key={slot} onClick={async () => { await addWeeklyMission(task.title, getCurrentWeekStart(), parseInt(slot), task.id); setPickingMissionSlot(null) }}
                                          className="text-[10px] bg-[#e8917a] text-white rounded-lg px-1.5 py-0.5 hover:bg-[#d4745d] transition-colors">{label}</button>
                                      ))}
                                      <button onClick={() => setPickingMissionSlot(null)} className="text-[10px] text-[#b8958a]">✕</button>
                                    </div>
                                  ) : (
                                    <button onClick={() => setPickingMissionSlot(task.id)}
                                      className="text-[10px] text-[#e8917a] hover:text-[#d4745d] transition-colors shrink-0 border border-[#f0d9d0] rounded-lg px-1.5 py-0.5"
                                      title="Add to mission block">+ Mission</button>
                                  )}
                                </>
                              )}
                              <button onClick={() => deleteRoadmapTask(task.id)} className="text-[#b8958a] hover:text-red-400 transition-colors text-sm shrink-0">×</button>
                            </div>
                          ))}
                          {isAddingHere ? (
                            <div className="flex gap-2">
                              <input value={newRoadmapTaskTitle} onChange={e => setNewRoadmapTaskTitle(e.target.value)}
                                onKeyDown={e => { if (e.key === 'Enter') addRoadmapTask(phaseOrderIndex, milestoneOrderIndex, milestone.id); if (e.key === 'Escape') setAddingRoadmapTask(null) }}
                                placeholder="Add action step..." autoFocus
                                className="flex-1 bg-white rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] placeholder-[#b8958a] outline-none focus:border-[#e8917a]" />
                              <button onClick={() => addRoadmapTask(phaseOrderIndex, milestoneOrderIndex, milestone.id)} className="bg-[#e8917a] text-white text-sm rounded-xl px-3 py-2 hover:bg-[#d4745d] transition-colors">Add</button>
                              <button onClick={() => setAddingRoadmapTask(null)} className="text-[#b8958a] text-sm px-2">✕</button>
                            </div>
                          ) : (
                            <button onClick={() => { setAddingRoadmapTask({ phaseIndex: phaseOrderIndex, milestoneIndex: milestoneOrderIndex }); setNewRoadmapTaskTitle('') }}
                              className="text-xs text-[#e8917a] hover:text-[#d4745d] transition-colors">+ Add action step</button>
                          )}

                        </div>
                      </details>
                    )
                  })}
                  {/* Add milestone button — always visible at bottom of phase */}
                  {addingMilestone === phase.id ? (
                    <div className="flex gap-2 mt-1">
                      <input value={newMilestoneTitle} onChange={e => setNewMilestoneTitle(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') addMilestone(phase.id); if (e.key === 'Escape') setAddingMilestoneForPhase(null) }}
                        placeholder="New milestone..." autoFocus
                        className="flex-1 bg-white rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] placeholder-[#b8958a] outline-none focus:border-[#e8917a]" />
                      <button onClick={() => addMilestone(phase.id)} className="bg-[#e8917a] text-white text-sm rounded-xl px-3 py-2 hover:bg-[#d4745d]">Add</button>
                      <button onClick={() => setAddingMilestoneForPhase(null)} className="text-[#b8958a] text-sm px-2">✕</button>
                    </div>
                  ) : (
                    <button onClick={() => { setAddingMilestoneForPhase(phase.id); setNewMilestoneTitle('') }}
                      className="text-xs text-[#e8917a] hover:text-[#d4745d] transition-colors pl-1">+ Add milestone</button>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Add Phase button */}
      {addingPhase ? (
        <div className="bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0] space-y-3">
          <div className="text-sm font-semibold text-[#3d2c2c]">New Phase</div>
          <input value={newPhaseName} onChange={e => setNewPhaseName(e.target.value)}
            placeholder="Phase name (e.g. Phase 4 – Growth)" autoFocus
            className="w-full bg-white rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] placeholder-[#b8958a] outline-none focus:border-[#e8917a]" />
          <input value={newPhaseGoal} onChange={e => setNewPhaseGoal(e.target.value)}
            placeholder="Goal description (optional)"
            className="w-full bg-white rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] placeholder-[#b8958a] outline-none focus:border-[#e8917a]" />
          <div className="flex gap-2">
            <button onClick={addPhase} className="bg-[#e8917a] text-white text-sm rounded-xl px-4 py-2 hover:bg-[#d4745d]">Add Phase</button>
            <button onClick={() => setAddingPhase(false)} className="text-[#b8958a] text-sm px-3">Cancel</button>
          </div>
        </div>
      ) : (
        <button onClick={() => setAddingPhase(true)}
          className="w-full bg-[#fffdf9] rounded-3xl p-4 border border-dashed border-[#f0d9d0] text-sm text-[#e8917a] hover:border-[#e8917a] transition-colors">
          + Add Phase
        </button>
      )}

      {/* AI Prompt Library */}
      <div className="bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0]">
        <div className="flex items-center justify-between mb-4">
          <div>
            <div className="text-xs uppercase tracking-[0.28em] text-[#b8958a] mb-1">Quick Reference</div>
            <h2 className="text-lg font-semibold text-[#3d2c2c]">AI Prompt Library</h2>
          </div>
          <button onClick={() => { setAddingPrompt(true); setNewPromptTitle(''); setNewPromptText('') }}
            className="text-xs bg-[#e8917a] text-white rounded-xl px-3 py-1.5 hover:bg-[#d4745d] transition-colors">+ Add</button>
        </div>

        {promptCards.length === 0 && !addingPrompt && (
          <div className="text-sm text-[#b8958a] italic text-center py-4">No prompts yet. Add your first one.</div>
        )}

        <div className="space-y-2">
          {promptCards.sort((a, b) => a.sort_order - b.sort_order).map(card => (
            <details key={card.id} className="rounded-2xl border border-[#f0d9d0] bg-[#fdf0ec] group">
              <summary className="list-none cursor-pointer px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  {editingPromptId === card.id ? (
                    <form onSubmit={e => { e.preventDefault(); updatePrompt(card.id) }} className="flex-1 flex items-center gap-1.5" onClick={e => e.stopPropagation()}>
                      <input autoFocus value={editingPromptTitle} onChange={e => setEditingPromptTitle(e.target.value)}
                        className="flex-1 text-sm font-medium rounded-lg px-2 py-0.5 border border-[#f0d9d0] text-[#3d2c2c] bg-white outline-none focus:border-[#e8917a] min-w-0" />
                      <button type="submit" className="text-[10px] text-[#4caf7d] font-semibold shrink-0">Save</button>
                      <button type="button" onClick={e => { e.stopPropagation(); setEditingPromptId(null) }} className="text-[10px] text-[#b8958a] shrink-0">✕</button>
                    </form>
                  ) : (
                    <span className="text-sm font-medium text-[#3d2c2c] flex-1 min-w-0 truncate">{card.title}</span>
                  )}
                  {editingPromptId !== card.id && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button onClick={e => { e.preventDefault(); e.stopPropagation(); copyPrompt(card.prompt) }}
                        className="text-[10px] text-[#b8958a] hover:text-[#e8917a] border border-[#f0d9d0] rounded-lg px-1.5 py-0.5 transition-colors">Copy</button>
                      <button onClick={e => { e.preventDefault(); e.stopPropagation(); setEditingPromptId(card.id); setEditingPromptTitle(card.title); setEditingPromptText(card.prompt) }}
                        className="text-[10px] text-[#b8958a] hover:text-[#e8917a] transition-colors">✎</button>
                      <button onClick={e => { e.preventDefault(); e.stopPropagation(); deletePrompt(card.id) }}
                        className="text-[10px] text-[#b8958a] hover:text-red-400 transition-colors">×</button>
                      <span className="text-[#b8958a] text-xs group-open:rotate-90 transition-transform">▸</span>
                    </div>
                  )}
                </div>
              </summary>
              <div className="px-4 pb-4 pt-2 border-t border-[#f0d9d0]">
                {editingPromptId === card.id ? (
                  <div className="space-y-2">
                    <textarea value={editingPromptText} onChange={e => setEditingPromptText(e.target.value)}
                      rows={6}
                      className="w-full bg-white rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] placeholder-[#b8958a] outline-none focus:border-[#e8917a] resize-none font-mono" />
                    <div className="flex gap-2">
                      <button onClick={() => updatePrompt(card.id)} className="bg-[#e8917a] text-white text-xs rounded-xl px-3 py-1.5 hover:bg-[#d4745d]">Save</button>
                      <button onClick={() => setEditingPromptId(null)} className="text-[#b8958a] text-xs px-2">Cancel</button>
                    </div>
                  </div>
                ) : (
                  <pre className="text-sm text-[#7a5c5c] whitespace-pre-wrap font-mono leading-relaxed">{card.prompt}</pre>
                )}
              </div>
            </details>
          ))}

          {addingPrompt && (
            <div className="rounded-2xl border border-[#e8917a] bg-[#fdf0ec] p-4 space-y-2">
              <input value={newPromptTitle} onChange={e => setNewPromptTitle(e.target.value)}
                placeholder="Prompt title (e.g. Caption Writer)" autoFocus
                className="w-full bg-white rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] placeholder-[#b8958a] outline-none focus:border-[#e8917a]" />
              <textarea value={newPromptText} onChange={e => setNewPromptText(e.target.value)}
                rows={5} placeholder="Paste your prompt here..."
                className="w-full bg-white rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] placeholder-[#b8958a] outline-none focus:border-[#e8917a] resize-none font-mono" />
              <div className="flex gap-2">
                <button onClick={addPrompt} className="bg-[#e8917a] text-white text-sm rounded-xl px-4 py-2 hover:bg-[#d4745d]">Save Prompt</button>
                <button onClick={() => setAddingPrompt(false)} className="text-[#b8958a] text-sm px-3">Cancel</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
  // Move Life Admin card to a Parking Lot bucket (cross-tab)
  const moveLifeCardToParkingLot = async (card: LifeAdminCard, bucket: ParkingLotCard['bucket']) => {
    const existing = parkingLotDBCards.filter(c => c.bucket === bucket)
    const { data } = await supabase.from('parking_lot_cards').insert({
      title: card.title, description: card.notes || null, notes: card.notes || null, bucket, tag: 'Moved', sort_order: existing.length, tab_source: 'parking-lot'
    }).select().single()
    if (data) {
      setParkingLotDBCards(prev => [...prev, data])
      const items = cardItems.filter(i => i.card_id === card.id && i.card_tab === 'life-admin')
      if (items.length > 0) {
        await Promise.all(items.map(i => supabase.from('card_items').update({ card_id: data.id, card_tab: 'parking-lot' }).eq('id', i.id)))
        setCardItems(prev => prev.map(i => i.card_id === card.id && i.card_tab === 'life-admin' ? { ...i, card_id: data.id, card_tab: 'parking-lot' as const } : i))
      }
      await supabase.from('life_admin_cards').delete().eq('id', card.id)
      setLifeAdminCards(prev => prev.filter(c => c.id !== card.id))
    }
    setEditingLifeCard(null)
  }

  // Move Parking Lot card to a Life Admin column (cross-tab)
  const moveParkingCardToLifeAdmin = async (card: ParkingLotCard, columnKey: LifeAdminCard['column_key']) => {
    const existing = lifeAdminCards.filter(c => c.column_key === columnKey)
    const { data } = await supabase.from('life_admin_cards').insert({
      title: card.title, notes: card.notes || card.description, column_key: columnKey, sort_order: existing.length, completed: columnKey === 'done', tab_source: 'life-admin'
    }).select().single()
    if (data) {
      setLifeAdminCards(prev => [...prev, data])
      const items = cardItems.filter(i => i.card_id === card.id && i.card_tab === 'parking-lot')
      if (items.length > 0) {
        await Promise.all(items.map(i => supabase.from('card_items').update({ card_id: data.id, card_tab: 'life-admin' }).eq('id', i.id)))
        setCardItems(prev => prev.map(i => i.card_id === card.id && i.card_tab === 'parking-lot' ? { ...i, card_id: data.id, card_tab: 'life-admin' as const } : i))
      }
      await supabase.from('parking_lot_cards').delete().eq('id', card.id)
      setParkingLotDBCards(prev => prev.filter(c => c.id !== card.id))
    }
    setEditingParkingCard(null)
  }

  // Card item CRUD (shared)
  const addCardItem = async (cardId: number, cardTab: 'life-admin' | 'parking-lot' | 'financial') => {
    if (!newItemLabel.trim()) return
    const existing = cardItems.filter(i => i.card_id === cardId && i.card_tab === cardTab)
    const { data } = await supabase.from('card_items').insert({ card_id: cardId, card_tab: cardTab, label: newItemLabel.trim(), completed: false, sort_order: existing.length }).select().single()
    if (data) setCardItems(prev => [...prev, data])
    setNewItemLabel('')
    setAddingItemForCard(null)
  }

  const toggleCardItem = async (item: CardItem) => {
    const updated = { ...item, completed: !item.completed }
    setCardItems(prev => prev.map(i => i.id === item.id ? updated : i))
    await supabase.from('card_items').update({ completed: !item.completed, updated_at: new Date().toISOString() }).eq('id', item.id)
  }

  const saveCardItemLabel = async (id: string, label: string) => {
    setCardItems(prev => prev.map(i => i.id === id ? { ...i, label } : i))
    await supabase.from('card_items').update({ label, updated_at: new Date().toISOString() }).eq('id', id)
    setEditingItemId(null)
  }

  const deleteCardItem = async (id: string) => {
    setCardItems(prev => prev.filter(i => i.id !== id))
    await supabase.from('card_items').delete().eq('id', id)
  }

  const reorderCardItemsByDrag = async (items: CardItem[], targetId: string) => {
    if (!draggingItemId || draggingItemId === targetId) return
    const dragged = items.find(i => i.id === draggingItemId)
    if (!dragged) return
    const without = items.filter(i => i.id !== draggingItemId)
    const targetIdx = without.findIndex(i => i.id === targetId)
    if (targetIdx < 0) return
    const origIdx = items.findIndex(i => i.id === draggingItemId)
    const origTargetIdx = items.findIndex(i => i.id === targetId)
    // dragging downward: drop after target; upward: drop before target
    without.splice(origIdx < origTargetIdx ? targetIdx + 1 : targetIdx, 0, dragged)
    const updates = without.map((it, i) => ({ ...it, sort_order: i }))
    setCardItems(prev => prev.map(c => updates.find(u => u.id === c.id) || c))
    await Promise.all(updates.map(u => supabase.from('card_items').update({ sort_order: u.sort_order }).eq('id', u.id)))
  }

  const reorderLibItemsByDrag = async (items: LibraryChecklistItem[], targetId: string) => {
    if (!draggingItemId || draggingItemId === targetId) return
    const dragged = items.find(i => i.id === draggingItemId)
    if (!dragged) return
    const origIdx = items.findIndex(i => i.id === draggingItemId)
    const origTargetIdx = items.findIndex(i => i.id === targetId)
    const without = items.filter(i => i.id !== draggingItemId)
    const targetIdx = without.findIndex(i => i.id === targetId)
    if (targetIdx < 0) return
    without.splice(origIdx < origTargetIdx ? targetIdx + 1 : targetIdx, 0, dragged)
    const updates = without.map((it, i) => ({ ...it, sort_order: i }))
    setLibChecklist(prev => prev.map(c => updates.find(u => u.id === c.id) || c))
    await Promise.all(updates.map(u => supabase.from('library_checklist').update({ sort_order: u.sort_order }).eq('id', u.id)))
  }

  const moveCardItemUp = async (items: CardItem[], index: number) => {
    if (index === 0) return
    const a = items[index], b = items[index - 1]
    setCardItems(prev => prev.map(i => i.id === a.id ? { ...i, sort_order: b.sort_order } : i.id === b.id ? { ...i, sort_order: a.sort_order } : i))
    await Promise.all([supabase.from('card_items').update({ sort_order: b.sort_order }).eq('id', a.id), supabase.from('card_items').update({ sort_order: a.sort_order }).eq('id', b.id)])
  }

  // Hoisted so both renderLifeAdminView and renderParkingLotView edit modals can use them
  const COLUMNS = [
    { key: 'priority' as const, label: 'Priority', color: '#fdf0ec', border: '#f0d9d0', badge: 'bg-[#e8917a] text-white' },
    { key: 'life-improvement' as const, label: 'Life Improvement', color: '#fffdf9', border: '#f0d9d0', badge: 'bg-[#f0d9d0] text-[#7a5c5c]' },
    { key: 'ideas-business' as const, label: 'Ideas for Business', color: '#f0f0ff', border: '#d8d8f8', badge: 'bg-[#d8d8f8] text-[#4a4a9a]' },
    { key: 'done' as const, label: 'Done', color: '#edf7f0', border: '#a8d5b5', badge: 'bg-[#a8d5b5] text-[#2d6a4f]' }
  ]
  const BUCKETS: {title: 'Vacations'|'Family Fun Ideas'|'Movies'|'Shows'|'Medical'|'Unsorted'; color: string; border: string}[] = [
    { title: 'Vacations', color: '#f0f0ff', border: '#d8d8f8' },
    { title: 'Family Fun Ideas', color: '#edf7f0', border: '#a8d5b5' },
    { title: 'Movies', color: '#fff8ec', border: '#f0d9d0' },
    { title: 'Shows', color: '#fdf0ec', border: '#f0d9d0' },
    { title: 'Medical', color: '#f5f0ff', border: '#d8c8f8' },
    { title: 'Unsorted', color: '#f8f8f8', border: '#e0e0e0' }
  ]

  const renderLifeAdminView = () => {

  const addLifeCard = async (columnKey: string) => {
    if (!newLifeCardTitle.trim()) return
    const existing = lifeAdminCards.filter(c => c.column_key === columnKey)
    const { data } = await supabase.from('life_admin_cards').insert({
      title: newLifeCardTitle.trim(),
      notes: newLifeCardNotes.trim() || null,
      column_key: columnKey,
      sort_order: existing.length,
      completed: columnKey === 'done'
    }).select().single()
    if (data) setLifeAdminCards(prev => [data, ...prev])
    setNewLifeCardTitle(''); setNewLifeCardNotes('')
    setAddingLifeCard(null)
  }

  const deleteLifeCard = async (id: number) => {
    setLifeAdminCards(prev => prev.filter(c => c.id !== id))
    await supabase.from('life_admin_cards').delete().eq('id', id)
  }

  const moveLifeCard = async (card: LifeAdminCard, targetColumn: LifeAdminCard['column_key']) => {
    const updated = { ...card, column_key: targetColumn, completed: targetColumn === 'done', updated_at: new Date().toISOString() }
    setLifeAdminCards(prev => prev.map(c => c.id === card.id ? updated : c))
    await supabase.from('life_admin_cards').update({ column_key: targetColumn, completed: targetColumn === 'done', updated_at: new Date().toISOString() }).eq('id', card.id)
  }

  const copyLifeCard = async (card: LifeAdminCard) => {
    const { data } = await supabase.from('life_admin_cards').insert({
      title: card.title + ' (copy)', notes: card.notes, column_key: card.column_key, sort_order: card.sort_order + 1, completed: false
    }).select().single()
    if (data) setLifeAdminCards(prev => [...prev, data])
  }

  const saveLifeCard = async (card: LifeAdminCard) => {
    setLifeAdminCards(prev => prev.map(c => c.id === card.id ? card : c))
    await supabase.from('life_admin_cards').update({ title: card.title, notes: card.notes, updated_at: new Date().toISOString() }).eq('id', card.id)
    setEditingLifeCard(null)
  }

  const moveLifeCardUp = async (cards: LifeAdminCard[], index: number) => {
    if (index === 0) return
    // Normalise sort_orders first so they are always unique integers 0,1,2...
    const normalised = cards.map((c, i) => ({ ...c, sort_order: i }))
    const a = normalised[index], b = normalised[index - 1]
    const swapped = normalised.map(c => {
      if (c.id === a.id) return { ...c, sort_order: b.sort_order }
      if (c.id === b.id) return { ...c, sort_order: a.sort_order }
      return c
    })
    setLifeAdminCards(prev => prev.map(c => { const s = swapped.find(x => x.id === c.id); return s ?? c }))
    await Promise.all(swapped.map(c => supabase.from('life_admin_cards').update({ sort_order: c.sort_order }).eq('id', c.id)))
  }

  const moveLifeCardDown = async (cards: LifeAdminCard[], index: number) => {
    if (index === cards.length - 1) return
    // Normalise sort_orders first so they are always unique integers 0,1,2...
    const normalised = cards.map((c, i) => ({ ...c, sort_order: i }))
    const a = normalised[index], b = normalised[index + 1]
    const swapped = normalised.map(c => {
      if (c.id === a.id) return { ...c, sort_order: b.sort_order }
      if (c.id === b.id) return { ...c, sort_order: a.sort_order }
      return c
    })
    setLifeAdminCards(prev => prev.map(c => { const s = swapped.find(x => x.id === c.id); return s ?? c }))
    await Promise.all(swapped.map(c => supabase.from('life_admin_cards').update({ sort_order: c.sort_order }).eq('id', c.id)))
  }

  const visibleColumns = showDoneColumn ? COLUMNS : COLUMNS.filter(c => c.key !== 'done')
  const doneCount = lifeAdminCards.filter(c => c.column_key === 'done').length
  const todayEventsForAdmin = getTodayEvents()

  return (
    <div className="space-y-4 pb-24 md:pb-6">

      {renderAbundanceQuickAdd(false)}

      {/* Nutrition shortcut */}
      <button onClick={() => setActiveTab('nutrition')} className="w-full bg-[#fffdf9] rounded-3xl p-4 border border-[#f0d9d0] flex items-center justify-between hover:bg-[#fdf0ec] transition-colors group">
        <div className="flex items-center gap-3">
          <span className="text-2xl">🥗</span>
          <div className="text-left">
            <div className="text-sm font-semibold text-[#3d2c2c]">Nutrition Plan</div>
            <div className="text-xs text-[#b8958a]">Day plans · Costco &amp; Publix lists</div>
          </div>
        </div>
        <span className="text-[#e8917a] text-lg group-hover:translate-x-0.5 transition-transform">→</span>
      </button>

      {/* Today's Events at top */}
      <div className="bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0]">
        <div className="text-xs uppercase tracking-[0.28em] text-[#b8958a] mb-3">Today&apos;s Events</div>
        <div className="space-y-2">
          {todayEventsForAdmin.length ? todayEventsForAdmin.map(event => (
            <div key={event.id} className="bg-[#fff8ec] rounded-2xl p-3 border-l-4" style={{ borderLeftColor: getFolderColor(event.folder || 'PERSONAL') }}>
              <div className="text-[#3d2c2c] font-medium text-sm">{event.title}</div>
              <div className="text-xs text-[#7a5c5c]">{formatEventDate(event.date)}{event.time ? ` · ${toNYTimeDisplay(event.date + 'T' + event.time + ':00')}` : ''}</div>
            </div>
          )) : <div className="text-sm text-[#b8958a] italic">No events today.</div>}
        </div>
      </div>


      {/* Edit modal */}
      {editingLifeCard && (
        <div className="fixed inset-0 bg-black/50 flex items-end md:items-center justify-center z-50 p-4" onClick={() => setEditingLifeCard(null)}>
          <div className="bg-[#fffdf9] rounded-2xl p-5 w-full max-w-md space-y-3 shadow-xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-semibold text-[#3d2c2c]">Edit Card</h3>
            <input value={editingLifeCard.title} onChange={e => setEditingLifeCard({ ...editingLifeCard, title: e.target.value })}
              className="w-full bg-[#fdf0ec] rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] outline-none focus:border-[#e8917a]" placeholder="Title" />
            <textarea value={editingLifeCard.notes || ''} onChange={e => setEditingLifeCard({ ...editingLifeCard, notes: e.target.value })}
              className="w-full bg-[#fdf0ec] rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] outline-none focus:border-[#e8917a] resize-none" rows={3} placeholder="Notes (optional)" />
            {/* Move within Life Admin */}
            <div>
              <div className="text-xs text-[#b8958a] mb-1">Life Admin column</div>
              <div className="grid grid-cols-2 gap-2">
                {COLUMNS.map(col => (
                  <button key={col.key} onClick={() => { moveLifeCard(editingLifeCard, col.key); setEditingLifeCard(null) }}
                    className={`text-xs py-2 rounded-xl border transition-all ${editingLifeCard.column_key === col.key ? 'bg-[#e8917a] text-white border-[#e8917a]' : 'bg-white border-[#f0d9d0] text-[#3d2c2c] hover:bg-[#fdf0ec]'}`}>
                    {col.label}
                  </button>
                ))}
              </div>
            </div>
            {/* Move to Parking Lot */}
            <div>
              <div className="text-xs text-[#b8958a] mb-1">Move to Parking Lot</div>
              <div className="grid grid-cols-2 gap-2">
                {BUCKETS.map(b => (
                  <button key={b.title} onClick={() => moveLifeCardToParkingLot(editingLifeCard, b.title)}
                    className="text-xs py-2 rounded-xl border bg-white border-[#f0d9d0] text-[#3d2c2c] hover:bg-[#fdf0ec] transition-all">
                    {b.title}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => saveLifeCard(editingLifeCard)} className="flex-1 bg-[#e8917a] text-white text-sm rounded-xl py-2 hover:bg-[#d4745d] transition-colors">Save</button>
              <button onClick={() => { copyLifeCard(editingLifeCard); setEditingLifeCard(null) }} className="text-xs bg-[#fdf0ec] text-[#e8917a] border border-[#f0d9d0] rounded-xl px-3 py-2">Copy</button>
              <button onClick={() => { deleteLifeCard(editingLifeCard.id); setEditingLifeCard(null) }} className="text-xs bg-white text-red-400 border border-red-200 rounded-xl px-3 py-2">Delete</button>
              <button onClick={() => setEditingLifeCard(null)} className="text-xs text-[#b8958a] px-2">Cancel</button>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {visibleColumns.map(col => {
          const cards = lifeAdminCards.filter(c => c.column_key === col.key).sort((a, b) => a.sort_order - b.sort_order)
          const isAdding = addingLifeCard?.column === col.key
          return (
            <div key={col.key} className="rounded-3xl p-4 border transition-all" style={{ backgroundColor: col.color, borderColor: dragOverLifeCardId === null && draggingLifeCardId !== null && dragOverColumn === col.key ? '#e8917a' : col.border }}
              onDragOver={e => { e.preventDefault(); setDragOverColumn(col.key) }}
              onDragLeave={() => setDragOverColumn(null)}
              onDrop={async e => {
                e.preventDefault()
                setDragOverColumn(null)
                if (draggingLifeCardId === null) return
                // Dropped onto column background (not a card) — move to end of column
                const colCards = lifeAdminCards.filter(c => c.column_key === col.key).sort((a,b) => a.sort_order - b.sort_order)
                const dragCard = lifeAdminCards.find(c => c.id === draggingLifeCardId)
                if (!dragCard || dragCard.column_key === col.key) return
                const newOrder = colCards.length
                setLifeAdminCards(prev => prev.map(c => c.id === draggingLifeCardId ? {...c, column_key: col.key, sort_order: newOrder} : c))
                await supabase.from('life_admin_cards').update({column_key: col.key, sort_order: newOrder}).eq('id', draggingLifeCardId)
                setDraggingLifeCardId(null)
              }}>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-[#3d2c2c]">{col.label}</h3>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${col.badge}`}>{cards.length}</span>
                </div>
                <div className="flex items-center gap-2">
                {(() => {
                  const on = col.key in lifeChecklistCols ? lifeChecklistCols[col.key] : col.key === 'priority'
                  return (
                    <button
                      role="switch"
                      aria-checked={on}
                      aria-label={`Show checklists in ${col.label}`}
                      title={on ? 'Checklists showing, tap to hide' : 'Checklists hidden, tap to show'}
                      onClick={() => {
                        const next = { ...lifeChecklistCols, [col.key]: !on }
                        setLifeChecklistCols(next)
                        supabase.from('user_prefs').upsert({ key: 'lifeAdminChecklistCols', value: next, updated_at: new Date().toISOString() }).then(() => {})
                      }}
                      className="flex items-center gap-1.5">
                      <span className="text-[10px] text-[#7a5c5c]">Checklists</span>
                      <span className={`relative w-8 h-5 rounded-full transition-colors ${on ? 'bg-[#e8917a]' : 'bg-[#e6d3cc]'}`}>
                        <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-3' : ''}`} />
                      </span>
                    </button>
                  )
                })()}
                <button onClick={() => { setAddingLifeCard(isAdding ? null : { column: col.key }); setNewLifeCardTitle(''); setNewLifeCardNotes('') }}
                  className="w-7 h-7 rounded-full bg-white/70 hover:bg-white text-[#e8917a] flex items-center justify-center text-base font-medium transition-colors border border-[#f0d9d0]">+</button>
                </div>
              </div>
              {isAdding && (
                <div className="mb-3 bg-white rounded-2xl p-3 border border-[#f0d9d0] space-y-2">
                  <input value={newLifeCardTitle} onChange={e => setNewLifeCardTitle(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') addLifeCard(col.key); if (e.key === 'Escape') setAddingLifeCard(null) }}
                    placeholder="What needs to happen?" autoFocus
                    className="w-full bg-[#fdf0ec] rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] placeholder-[#b8958a] outline-none focus:border-[#e8917a]" />
                  <input value={newLifeCardNotes} onChange={e => setNewLifeCardNotes(e.target.value)}
                    placeholder="Notes (optional)"
                    className="w-full bg-[#fdf0ec] rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] placeholder-[#b8958a] outline-none focus:border-[#e8917a]" />
                  <div className="flex gap-2">
                    <button onClick={() => addLifeCard(col.key)} className="flex-1 bg-[#e8917a] text-white text-sm rounded-xl py-2 transition-colors hover:bg-[#d4745d]">Add</button>
                    <button onClick={() => setAddingLifeCard(null)} className="flex-1 bg-white text-[#7a5c5c] text-sm rounded-xl py-2 border border-[#f0d9d0] transition-colors">Cancel</button>
                  </div>
                </div>
              )}
              <div className="space-y-2">
                {cards.length === 0 && !isAdding && <div className="text-xs text-[#b8958a] italic py-2">Nothing here yet</div>}
                {cards.map((card, ci) => {
                  const cardKey = `life-admin-${card.id}`
                  const thisItems = cardItems.filter(i => i.card_id === card.id && i.card_tab === 'life-admin').sort((a, b) => a.sort_order - b.sort_order)
                  const isExpanded = cardKey in expandedCardItems ? expandedCardItems[cardKey] !== false : thisItems.length > 0
                  return (
                  <div key={card.id}
                    draggable
                    onDragStart={() => { setDraggingLifeCardId(card.id); setDragOverLifeCardId(null) }}
                    onDragEnd={() => { setDraggingLifeCardId(null); setDragOverLifeCardId(null); setDragOverColumn(null) }}
                    onDragOver={e => { e.preventDefault(); e.stopPropagation(); setDragOverLifeCardId(card.id) }}
                    onDragLeave={() => setDragOverLifeCardId(null)}
                    onDrop={async e => {
                      e.preventDefault(); e.stopPropagation()
                      setDragOverLifeCardId(null)
                      if (draggingLifeCardId === null || draggingLifeCardId === card.id) return
                      const dragCard = lifeAdminCards.find(c => c.id === draggingLifeCardId)
                      if (!dragCard) return
                      const colCards = lifeAdminCards.filter(c => c.column_key === col.key).sort((a,b) => a.sort_order - b.sort_order)
                      // Remove drag card from its current position in the column if same column
                      const withoutDrag = colCards.filter(c => c.id !== draggingLifeCardId)
                      const targetIdx = withoutDrag.findIndex(c => c.id === card.id)
                      withoutDrag.splice(targetIdx, 0, {...dragCard, column_key: col.key})
                      const updates = withoutDrag.map((c, i) => ({...c, sort_order: i}))
                      setLifeAdminCards(prev => {
                        const others = prev.filter(c => c.column_key !== col.key && c.id !== draggingLifeCardId)
                        return [...others, ...updates]
                      })
                      await Promise.all(updates.map(c => supabase.from('life_admin_cards').update({column_key: col.key, sort_order: c.sort_order}).eq('id', c.id)))
                      setDraggingLifeCardId(null)
                    }}
                    className={`bg-white rounded-2xl px-3 py-3 border transition-all group cursor-grab active:cursor-grabbing ${dragOverLifeCardId === card.id ? 'border-[#e8917a] shadow-lg scale-[1.01]' : draggingLifeCardId === card.id ? 'opacity-40 border-[#e8917a]' : 'border-[#f0d9d0] hover:border-[#e8917a]'}`}>
                    <div className="flex items-start gap-2">
                      {/* Up/down arrows */}
                      <div className="flex flex-col gap-0.5 pt-0.5 shrink-0">
                        <button onClick={() => moveLifeCardUp(cards, ci)} disabled={ci === 0}
                          className="text-[10px] text-[#b8958a] hover:text-[#3d2c2c] disabled:opacity-20 leading-none">▲</button>
                        <button onClick={() => moveLifeCardDown(cards, ci)} disabled={ci === cards.length - 1}
                          className="text-[10px] text-[#b8958a] hover:text-[#3d2c2c] disabled:opacity-20 leading-none">▼</button>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className={`text-sm font-medium cursor-pointer ${card.completed ? 'line-through text-[#b8958a]' : 'text-[#3d2c2c]'}`} onClick={() => setEditingLifeCard(card)}>{card.title}</div>
                        {card.notes && <div className="text-xs text-[#7a5c5c] mt-0.5">{card.notes}</div>}
                        {/* Checklist toggle */}
                        {(col.key in lifeChecklistCols ? lifeChecklistCols[col.key] : col.key === 'priority') ? (
                        <button onClick={() => setExpandedCardItems(prev => ({ ...prev, [cardKey]: !isExpanded }))}
                          className="text-[10px] text-[#b8958a] hover:text-[#e8917a] mt-1 transition-colors">
                          {isExpanded ? `▴ checklist${thisItems.length > 0 ? ` (${thisItems.filter(i=>i.completed).length}/${thisItems.length})` : ''}` : '▾ checklist'}
                        </button>
                        ) : (
                        <button onClick={() => setPeekLifeCards(prev => ({ ...prev, [cardKey]: !prev[cardKey] }))}
                          className="text-[10px] text-[#b8958a] hover:text-[#e8917a] mt-1 transition-colors">
                          {peekLifeCards[cardKey]
                            ? '▴ hide checklist'
                            : `▾ show checklist${thisItems.length > 0 ? ` (${thisItems.filter(i=>i.completed).length}/${thisItems.length})` : ''}`}
                        </button>
                        )}
                      </div>
                      <span className="text-[#f0d9d0] group-hover:text-[#e8917a] text-sm transition-colors shrink-0 cursor-pointer" onClick={() => setEditingLifeCard(card)}>✎</span>
                    </div>
                    {/* Expandable checklist */}
                    {((col.key in lifeChecklistCols ? lifeChecklistCols[col.key] : col.key === 'priority') ? isExpanded : !!peekLifeCards[cardKey]) && (
                      <div className="mt-2 pl-6 space-y-1">
                        {thisItems.map((item, ii) => (
                          <div key={item.id}
                            draggable={editingItemId !== item.id}
                            onDragStart={e => { e.stopPropagation(); setDraggingItemId(item.id); setDragOverItemId(null) }}
                            onDragEnd={e => { e.stopPropagation(); setDraggingItemId(null); setDragOverItemId(null) }}
                            onDragOver={e => { if (!draggingItemId) return; e.preventDefault(); e.stopPropagation(); setDragOverItemId(item.id) }}
                            onDragLeave={() => setDragOverItemId(null)}
                            onDrop={async e => {
                              if (!draggingItemId) return
                              e.preventDefault(); e.stopPropagation()
                              setDragOverItemId(null)
                              await reorderCardItemsByDrag(thisItems, item.id)
                              setDraggingItemId(null)
                            }}
                            className={`flex items-center gap-2 group/item rounded transition-all ${dragOverItemId === item.id && draggingItemId !== item.id ? 'bg-[#fdf0ec] ring-1 ring-[#e8917a]' : ''} ${draggingItemId === item.id ? 'opacity-40' : ''}`}>
                            <span className="text-[10px] text-[#d4b8b0] cursor-grab active:cursor-grabbing select-none leading-none shrink-0" title="Drag to reorder">⋮⋮</span>
                            <button onClick={() => toggleCardItem(item)}
                              className={`w-4 h-4 rounded border-2 shrink-0 flex items-center justify-center transition-all ${item.completed ? 'bg-[#4caf7d] border-[#4caf7d]' : 'border-[#f0d9d0] bg-white'}`}>
                              {item.completed && <span className="text-white text-[8px] font-bold">✓</span>}
                            </button>
                            {editingItemId === item.id ? (
                              <input value={editingItemLabel} onChange={e => setEditingItemLabel(e.target.value)}
                                onBlur={() => saveCardItemLabel(item.id, editingItemLabel)}
                                onKeyDown={e => { if (e.key === 'Enter') saveCardItemLabel(item.id, editingItemLabel); if (e.key === 'Escape') setEditingItemId(null) }}
                                autoFocus className="flex-1 text-xs bg-[#fdf0ec] rounded px-1 border border-[#e8917a] outline-none text-[#3d2c2c]" />
                            ) : (
                              <span onClick={() => { setEditingItemId(item.id); setEditingItemLabel(item.label) }}
                                className={`flex-1 text-xs cursor-text ${item.completed ? 'line-through text-[#b8958a]' : 'text-[#3d2c2c]'}`}>{item.label}</span>
                            )}
                            <div className="flex gap-0.5 opacity-0 group-hover/item:opacity-100 transition-opacity">
                              <button onClick={() => moveCardItemUp(thisItems, ii)} disabled={ii === 0} className="text-[8px] text-[#b8958a] disabled:opacity-20">▲</button>
                              <button onClick={() => deleteCardItem(item.id)} className="text-[8px] text-red-400 hover:text-red-600">✕</button>
                            </div>
                          </div>
                        ))}
                        {addingItemForCard === cardKey ? (
                          <div className="flex gap-1 mt-1">
                            <input value={newItemLabel} onChange={e => setNewItemLabel(e.target.value)}
                              onKeyDown={e => { if (e.key === 'Enter') addCardItem(card.id, 'life-admin'); if (e.key === 'Escape') { setAddingItemForCard(null); setNewItemLabel('') } }}
                              placeholder="Checklist item..." autoFocus
                              className="flex-1 text-xs bg-[#fdf0ec] rounded px-2 py-1 border border-[#f0d9d0] outline-none focus:border-[#e8917a] text-[#3d2c2c] placeholder-[#b8958a]" />
                            <button onClick={() => addCardItem(card.id, 'life-admin')} className="text-xs bg-[#e8917a] text-white rounded px-2 py-1">Add</button>
                            <button onClick={() => { setAddingItemForCard(null); setNewItemLabel('') }} className="text-xs text-[#b8958a]">✕</button>
                          </div>
                        ) : (
                          <button onClick={() => { setAddingItemForCard(cardKey); setNewItemLabel('') }}
                            className="text-[10px] text-[#b8958a] hover:text-[#e8917a] mt-1 transition-colors">+ add item</button>
                        )}
                      </div>
                    )}
                  </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      {/* Life Admin controls — at bottom */}
      <div className="bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0]">
        <div className="text-xs uppercase tracking-[0.28em] text-[#b8958a] mb-2">Life Admin</div>
        <h2 className="text-xl font-semibold text-[#3d2c2c]">Concrete life logistics</h2>
        <p className="text-sm text-[#7a5c5c] mt-1">Top Priority items surface in today’s focus automatically.</p>
        <div className="flex items-center gap-3 mt-3">
          <button onClick={() => setShowDoneColumn(prev => !prev)}
            className="text-xs text-[#b8958a] hover:text-[#7a5c5c] transition-colors border border-[#f0d9d0] rounded-full px-3 py-1">
            {showDoneColumn ? 'Hide Done' : `Show Done (${doneCount})`}
          </button>
          {doneCount > 0 && (
            <button onClick={async () => {
              if (!window.confirm(`Delete all ${doneCount} done item${doneCount > 1 ? 's' : ''}? This cannot be undone.`)) return
              const doneIds = lifeAdminCards.filter(c => c.column_key === 'done').map(c => c.id)
              setLifeAdminCards(prev => prev.filter(c => c.column_key !== 'done'))
              await supabase.from('life_admin_cards').delete().in('id', doneIds)
            }}
              className="text-xs text-red-400 hover:text-red-600 transition-colors border border-red-200 rounded-full px-3 py-1">
              Clear Done ({doneCount})
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
  const renderParkingLotView = () => {
  const TAGS = ['New Idea', 'Need to Add to Calendar', 'Future Lab', 'Maybe Later', 'Needs Review']
  const TAG_COLORS: Record<string, string> = {
    'New Idea': 'bg-blue-100 text-blue-700',
    'Need to Add to Calendar': 'bg-[#fff8ec] text-[#b07d0a] border border-[#f6c94e]',
    'Future Lab': 'bg-purple-100 text-purple-700',
    'Maybe Later': 'bg-[#f0d9d0] text-[#7a5c5c]',
    'Needs Review': 'bg-orange-100 text-orange-700'
  }

  const addParkingCard = async (bucket: 'Vacations'|'Family Fun Ideas'|'Movies'|'Shows'|'Medical'|'Unsorted') => {
    if (!newCardTitle.trim()) return
    const existing = parkingLotDBCards.filter(c => c.bucket === bucket)
    const { data } = await supabase.from('parking_lot_cards').insert({
      title: newCardTitle.trim(), description: newCardDesc.trim() || null,
      bucket, tag: newCardTag, sort_order: existing.length
    }).select().single()
    if (data) setParkingLotDBCards(prev => [data, ...prev])
    setNewCardTitle(''); setNewCardDesc(''); setNewCardTag('New Idea')
    setAddingParkingCard(null)
  }

  const deleteParkingCard = async (id: number) => {
    setParkingLotDBCards(prev => prev.filter(c => c.id !== id))
    await supabase.from('parking_lot_cards').delete().eq('id', id)
  }

  const copyParkingCard = async (card: ParkingLotCard) => {
    const { data } = await supabase.from('parking_lot_cards').insert({
      title: card.title + ' (copy)', description: card.description, bucket: card.bucket, tag: card.tag, sort_order: card.sort_order + 1
    }).select().single()
    if (data) setParkingLotDBCards(prev => [...prev, data])
  }

  const saveParkingCard = async (card: ParkingLotCard) => {
    setParkingLotDBCards(prev => prev.map(c => c.id === card.id ? card : c))
    await supabase.from('parking_lot_cards').update({ title: card.title, description: card.description, bucket: card.bucket, tag: card.tag, updated_at: new Date().toISOString() }).eq('id', card.id)
    setEditingParkingCard(null)
  }

  const moveParkingCardUp = async (cards: ParkingLotCard[], index: number) => {
    if (index === 0) return
    const normalised = cards.map((c, i) => ({ ...c, sort_order: i }))
    const a = normalised[index], b = normalised[index - 1]
    const swapped = normalised.map(c => {
      if (c.id === a.id) return { ...c, sort_order: b.sort_order }
      if (c.id === b.id) return { ...c, sort_order: a.sort_order }
      return c
    })
    setParkingLotDBCards(prev => prev.map(c => { const s = swapped.find(x => x.id === c.id); return s ?? c }))
    await Promise.all(swapped.map(c => supabase.from('parking_lot_cards').update({ sort_order: c.sort_order }).eq('id', c.id)))
  }

  const moveParkingCardDown = async (cards: ParkingLotCard[], index: number) => {
    if (index === cards.length - 1) return
    const normalised = cards.map((c, i) => ({ ...c, sort_order: i }))
    const a = normalised[index], b = normalised[index + 1]
    const swapped = normalised.map(c => {
      if (c.id === a.id) return { ...c, sort_order: b.sort_order }
      if (c.id === b.id) return { ...c, sort_order: a.sort_order }
      return c
    })
    setParkingLotDBCards(prev => prev.map(c => { const s = swapped.find(x => x.id === c.id); return s ?? c }))
    await Promise.all(swapped.map(c => supabase.from('parking_lot_cards').update({ sort_order: c.sort_order }).eq('id', c.id)))
  }

  return (
    <div className="space-y-4 pb-24 md:pb-6">
      <div className="bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0]">
        <div className="text-xs uppercase tracking-[0.28em] text-[#b8958a] mb-2">Parking Lot</div>
        <h2 className="text-2xl font-semibold text-[#3d2c2c]">Hold ideas without hijacking execution</h2>
        <p className="text-sm text-[#7a5c5c] mt-1">Capture now, sort later. Nothing here is urgent.</p>
      </div>

      {/* Edit modal */}
      {editingParkingCard && (
        <div className="fixed inset-0 bg-black/50 flex items-end md:items-center justify-center z-50 p-4" onClick={() => setEditingParkingCard(null)}>
          <div className="bg-[#fffdf9] rounded-2xl p-5 w-full max-w-md space-y-3 shadow-xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-semibold text-[#3d2c2c]">Edit Card</h3>
            <input value={editingParkingCard.title} onChange={e => setEditingParkingCard({ ...editingParkingCard, title: e.target.value })}
              className="w-full bg-[#fdf0ec] rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] outline-none focus:border-[#e8917a]" placeholder="Title" />
            <input value={editingParkingCard.description || ''} onChange={e => setEditingParkingCard({ ...editingParkingCard, description: e.target.value })}
              className="w-full bg-[#fdf0ec] rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] outline-none focus:border-[#e8917a]" placeholder="Description (optional)" />
            <select value={editingParkingCard.tag} onChange={e => setEditingParkingCard({ ...editingParkingCard, tag: e.target.value })}
              className="w-full bg-[#fdf0ec] rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] outline-none focus:border-[#e8917a]">
              {TAGS.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            {/* Move within Parking Lot */}
            <div>
              <div className="text-xs text-[#b8958a] mb-1">Parking Lot bucket</div>
              <div className="grid grid-cols-2 gap-2">
                {BUCKETS.map(b => (
                  <button key={b.title} onClick={() => setEditingParkingCard({ ...editingParkingCard, bucket: b.title })}
                    className={`text-xs py-2 rounded-xl border transition-all ${editingParkingCard.bucket === b.title ? 'bg-[#e8917a] text-white border-[#e8917a]' : 'bg-white border-[#f0d9d0] text-[#3d2c2c] hover:bg-[#fdf0ec]'}`}>
                    {b.title}
                  </button>
                ))}
              </div>
            </div>
            {/* Move to Life Admin */}
            <div>
              <div className="text-xs text-[#b8958a] mb-1">Move to Life Admin</div>
              <div className="grid grid-cols-2 gap-2">
                {COLUMNS.map(col => (
                  <button key={col.key} onClick={() => moveParkingCardToLifeAdmin(editingParkingCard, col.key)}
                    className="text-xs py-2 rounded-xl border bg-white border-[#f0d9d0] text-[#3d2c2c] hover:bg-[#fdf0ec] transition-all">
                    {col.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => saveParkingCard(editingParkingCard)} className="flex-1 bg-[#e8917a] text-white text-sm rounded-xl py-2 hover:bg-[#d4745d] transition-colors">Save</button>
              <button onClick={() => { copyParkingCard(editingParkingCard); setEditingParkingCard(null) }} className="text-xs bg-[#fdf0ec] text-[#e8917a] border border-[#f0d9d0] rounded-xl px-3 py-2">Copy</button>
              <button onClick={() => { deleteParkingCard(editingParkingCard.id); setEditingParkingCard(null) }} className="text-xs bg-white text-red-400 border border-red-200 rounded-xl px-3 py-2">Delete</button>
              <button onClick={() => setEditingParkingCard(null)} className="text-xs text-[#b8958a] px-2">Cancel</button>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {BUCKETS.map(bucket => {
          const cards = parkingLotDBCards.filter(c => c.bucket === bucket.title).sort((a, b) => a.sort_order - b.sort_order)
          const isAdding = addingParkingCard?.bucket === bucket.title
          return (
            <div key={bucket.title} className="rounded-3xl p-4 border transition-all" style={{ backgroundColor: bucket.color, borderColor: dragOverParkingCardId === null && draggingParkingCardId !== null && dragOverBucket === bucket.title ? '#e8917a' : bucket.border }}
              onDragOver={e => { e.preventDefault(); setDragOverBucket(bucket.title) }}
              onDragLeave={() => setDragOverBucket(null)}
              onDrop={async e => {
                e.preventDefault()
                setDragOverBucket(null)
                if (draggingParkingCardId === null) return
                const dragCard = parkingLotDBCards.find(c => c.id === draggingParkingCardId)
                if (!dragCard || dragCard.bucket === bucket.title) return
                const colCards = parkingLotDBCards.filter(c => c.bucket === bucket.title).sort((a,b) => a.sort_order - b.sort_order)
                const newOrder = colCards.length
                setParkingLotDBCards(prev => prev.map(c => c.id === draggingParkingCardId ? {...c, bucket: bucket.title, sort_order: newOrder} : c))
                await supabase.from('parking_lot_cards').update({bucket: bucket.title, sort_order: newOrder}).eq('id', draggingParkingCardId)
                setDraggingParkingCardId(null)
              }}>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-[#3d2c2c]">{bucket.title}</h3>
                  <span className="text-xs text-[#b8958a]">{cards.length}</span>
                </div>
                <button onClick={() => { setAddingParkingCard(isAdding ? null : { bucket: bucket.title }); setNewCardTitle(''); setNewCardDesc(''); setNewCardTag('New Idea') }}
                  className="w-7 h-7 rounded-full bg-white/70 hover:bg-white text-[#e8917a] flex items-center justify-center text-base font-medium transition-colors border border-[#f0d9d0]">+</button>
              </div>
              {isAdding && (
                <div className="mb-3 bg-white rounded-2xl p-3 border border-[#f0d9d0] space-y-2">
                  <input value={newCardTitle} onChange={e => setNewCardTitle(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') addParkingCard(bucket.title); if (e.key === 'Escape') setAddingParkingCard(null) }}
                    placeholder="Quick capture..." autoFocus
                    className="w-full bg-[#fdf0ec] rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] placeholder-[#b8958a] outline-none focus:border-[#e8917a]" />
                  <input value={newCardDesc} onChange={e => setNewCardDesc(e.target.value)} placeholder="One-line description (optional)"
                    className="w-full bg-[#fdf0ec] rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] placeholder-[#b8958a] outline-none focus:border-[#e8917a]" />
                  <select value={newCardTag} onChange={e => setNewCardTag(e.target.value)}
                    className="w-full bg-[#fdf0ec] rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] outline-none focus:border-[#e8917a]">
                    {TAGS.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <div className="flex gap-2">
                    <button onClick={() => addParkingCard(bucket.title)} className="flex-1 bg-[#e8917a] text-white text-sm rounded-xl py-2 hover:bg-[#d4745d] transition-colors">Add</button>
                    <button onClick={() => setAddingParkingCard(null)} className="flex-1 bg-white text-[#7a5c5c] text-sm rounded-xl py-2 border border-[#f0d9d0]">Cancel</button>
                  </div>
                </div>
              )}
              <div className="space-y-2">
                {cards.length === 0 && !isAdding && <div className="text-xs text-[#b8958a] italic py-2">Nothing parked here yet</div>}
                {cards.map((card, ci) => {
                  const pCardKey = `parking-lot-${card.id}`
                  const pItems = cardItems.filter(i => i.card_id === card.id && i.card_tab === 'parking-lot').sort((a, b) => a.sort_order - b.sort_order)
                  const pIsExpanded = pCardKey in expandedCardItems ? expandedCardItems[pCardKey] !== false : pItems.length > 0
                  return (
                  <div key={card.id}
                    draggable
                    onDragStart={() => { setDraggingParkingCardId(card.id); setDragOverParkingCardId(null) }}
                    onDragEnd={() => { setDraggingParkingCardId(null); setDragOverParkingCardId(null); setDragOverBucket(null) }}
                    onDragOver={e => { e.preventDefault(); e.stopPropagation(); setDragOverParkingCardId(card.id) }}
                    onDragLeave={() => setDragOverParkingCardId(null)}
                    onDrop={async e => {
                      e.preventDefault(); e.stopPropagation()
                      setDragOverParkingCardId(null)
                      if (draggingParkingCardId === null || draggingParkingCardId === card.id) return
                      const dragCard = parkingLotDBCards.find(c => c.id === draggingParkingCardId)
                      if (!dragCard) return
                      const colCards = parkingLotDBCards.filter(c => c.bucket === bucket.title).sort((a,b) => a.sort_order - b.sort_order)
                      const withoutDrag = colCards.filter(c => c.id !== draggingParkingCardId)
                      const targetIdx = withoutDrag.findIndex(c => c.id === card.id)
                      withoutDrag.splice(targetIdx, 0, {...dragCard, bucket: bucket.title})
                      const updates = withoutDrag.map((c, i) => ({...c, sort_order: i}))
                      setParkingLotDBCards(prev => {
                        const others = prev.filter(c => c.bucket !== bucket.title && c.id !== draggingParkingCardId)
                        return [...others, ...updates]
                      })
                      await Promise.all(updates.map(c => supabase.from('parking_lot_cards').update({bucket: bucket.title, sort_order: c.sort_order}).eq('id', c.id)))
                      setDraggingParkingCardId(null)
                    }}
                    className={`bg-white rounded-2xl px-3 py-3 border transition-all group cursor-grab active:cursor-grabbing ${dragOverParkingCardId === card.id ? 'border-[#e8917a] shadow-lg scale-[1.01]' : draggingParkingCardId === card.id ? 'opacity-40 border-[#e8917a]' : 'border-white hover:border-[#e8917a]'}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col gap-0.5 pt-0.5 shrink-0">
                        <button onClick={() => moveParkingCardUp(cards, ci)} disabled={ci === 0}
                          className="text-[10px] text-[#b8958a] hover:text-[#3d2c2c] disabled:opacity-20 leading-none">▲</button>
                        <button onClick={() => moveParkingCardDown(cards, ci)} disabled={ci === cards.length - 1}
                          className="text-[10px] text-[#b8958a] hover:text-[#3d2c2c] disabled:opacity-20 leading-none">▼</button>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-[#3d2c2c] cursor-pointer" onClick={() => setEditingParkingCard(card)}>{card.title}</div>
                        {card.description && <div className="text-xs text-[#7a5c5c] mt-0.5">{card.description}</div>}
                        <button onClick={() => setExpandedCardItems(prev => ({ ...prev, [pCardKey]: !pIsExpanded }))}
                          className="text-[10px] text-[#b8958a] hover:text-[#e8917a] mt-1 transition-colors">
                          {pIsExpanded ? `▴ checklist${pItems.length > 0 ? ` (${pItems.filter(i=>i.completed).length}/${pItems.length})` : ''}` : '▾ checklist'}
                        </button>
                      </div>
                      <span className="text-[#f0d9d0] group-hover:text-[#e8917a] text-sm transition-colors shrink-0 cursor-pointer" onClick={() => setEditingParkingCard(card)}>✎</span>
                    </div>
                    {pIsExpanded && (
                      <div className="mt-2 pl-6 space-y-1">
                        {pItems.map((item, ii) => (
                          <div key={item.id}
                            draggable={editingItemId !== item.id}
                            onDragStart={e => { e.stopPropagation(); setDraggingItemId(item.id); setDragOverItemId(null) }}
                            onDragEnd={e => { e.stopPropagation(); setDraggingItemId(null); setDragOverItemId(null) }}
                            onDragOver={e => { if (!draggingItemId) return; e.preventDefault(); e.stopPropagation(); setDragOverItemId(item.id) }}
                            onDragLeave={() => setDragOverItemId(null)}
                            onDrop={async e => {
                              if (!draggingItemId) return
                              e.preventDefault(); e.stopPropagation()
                              setDragOverItemId(null)
                              await reorderCardItemsByDrag(pItems, item.id)
                              setDraggingItemId(null)
                            }}
                            className={`flex items-center gap-2 group/item rounded transition-all ${dragOverItemId === item.id && draggingItemId !== item.id ? 'bg-[#fdf0ec] ring-1 ring-[#e8917a]' : ''} ${draggingItemId === item.id ? 'opacity-40' : ''}`}>
                            <span className="text-[10px] text-[#d4b8b0] cursor-grab active:cursor-grabbing select-none leading-none shrink-0" title="Drag to reorder">⋮⋮</span>
                            <button onClick={() => toggleCardItem(item)}
                              className={`w-4 h-4 rounded border-2 shrink-0 flex items-center justify-center transition-all ${item.completed ? 'bg-[#4caf7d] border-[#4caf7d]' : 'border-[#f0d9d0] bg-white'}`}>
                              {item.completed && <span className="text-white text-[8px] font-bold">✓</span>}
                            </button>
                            {editingItemId === item.id ? (
                              <input value={editingItemLabel} onChange={e => setEditingItemLabel(e.target.value)}
                                onBlur={() => saveCardItemLabel(item.id, editingItemLabel)}
                                onKeyDown={e => { if (e.key === 'Enter') saveCardItemLabel(item.id, editingItemLabel); if (e.key === 'Escape') setEditingItemId(null) }}
                                autoFocus className="flex-1 text-xs bg-[#fdf0ec] rounded px-1 border border-[#e8917a] outline-none text-[#3d2c2c]" />
                            ) : (
                              <span onClick={() => { setEditingItemId(item.id); setEditingItemLabel(item.label) }}
                                className={`flex-1 text-xs cursor-text ${item.completed ? 'line-through text-[#b8958a]' : 'text-[#3d2c2c]'}`}>{item.label}</span>
                            )}
                            <div className="flex gap-0.5 opacity-0 group-hover/item:opacity-100 transition-opacity">
                              <button onClick={() => moveCardItemUp(pItems, ii)} disabled={ii === 0} className="text-[8px] text-[#b8958a] disabled:opacity-20">▲</button>
                              <button onClick={() => deleteCardItem(item.id)} className="text-[8px] text-red-400 hover:text-red-600">✕</button>
                            </div>
                          </div>
                        ))}
                        {addingItemForCard === pCardKey ? (
                          <div className="flex gap-1 mt-1">
                            <input value={newItemLabel} onChange={e => setNewItemLabel(e.target.value)}
                              onKeyDown={e => { if (e.key === 'Enter') addCardItem(card.id, 'parking-lot'); if (e.key === 'Escape') { setAddingItemForCard(null); setNewItemLabel('') } }}
                              placeholder="Checklist item..." autoFocus
                              className="flex-1 text-xs bg-[#fdf0ec] rounded px-2 py-1 border border-[#f0d9d0] outline-none focus:border-[#e8917a] text-[#3d2c2c] placeholder-[#b8958a]" />
                            <button onClick={() => addCardItem(card.id, 'parking-lot')} className="text-xs bg-[#e8917a] text-white rounded px-2 py-1">Add</button>
                            <button onClick={() => { setAddingItemForCard(null); setNewItemLabel('') }} className="text-xs text-[#b8958a]">✕</button>
                          </div>
                        ) : (
                          <button onClick={() => { setAddingItemForCard(pCardKey); setNewItemLabel('') }}
                            className="text-[10px] text-[#b8958a] hover:text-[#e8917a] mt-1 transition-colors">+ add item</button>
                        )}
                      </div>
                    )}
                    <div className="mt-2">
                      <span className={`inline-flex text-xs px-2 py-0.5 rounded-full font-medium ${TAG_COLORS[card.tag] || 'bg-[#f0d9d0] text-[#7a5c5c]'}`}>{card.tag}</span>
                    </div>
                  </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
  const renderCalendarView = () => (
    <div className="space-y-4">
      <div className="bg-[#fffaf6] rounded-3xl p-5 md:p-6"><div className="text-xs uppercase tracking-[0.28em] text-[#b497a1] mb-2">Calendar</div><h2 className="text-2xl font-semibold text-[#6f5460]">Date-and-events truth source</h2><p className="text-sm text-[#a68592] mt-1">Appointments, field trips, practices, launches, send dates, and scheduled commitments.</p></div>
      {renderFullCalendar()}
    </div>
  )

  const renderChecklist = (type: 'daily-digest' | 'send-outs', title: string) => {
    const items = getChecklistItems(type)
    const tabKey = type === 'daily-digest' ? 'digest' : 'sendouts'
    
    return (
      <div className="bg-[#fffaf6] rounded-xl p-3 md:p-4">
        <div className="flex items-center justify-between mb-3 md:mb-4">
          <h2 className="text-base md:text-lg font-bold text-[#6f5460]">{title}</h2>
          <button
            onClick={() => setHideCompleted(prev => ({ ...prev, [tabKey]: !prev[tabKey] }))}
            className="text-xs text-[#a68592] hover:text-[#6f5460] transition-colors"
          >
            {hideCompleted[tabKey] ? 'Show' : 'Hide'} completed
          </button>
        </div>

        <div className="space-y-2">
          {items.map(item => (
            <div key={item.id} className="flex items-center gap-3 p-2 hover:bg-[#f3e5ea] rounded-lg transition-colors group">
              <input
                type="checkbox"
                checked={item.completed}
                onChange={() => toggleComplete(item)}
                className="w-4 h-4 rounded border-gray-600 bg-[#f3e5ea] text-blue-500 focus:ring-blue-500 focus:ring-offset-0"
              />
              <span
                onClick={() => setEditingTask(item)}
                className={`text-sm cursor-pointer flex-1 ${
                  item.completed ? 'line-through text-[#b497a1]' : 'text-gray-200'
                }`}
              >
                {item.title}
              </span>
            </div>
          ))}
          
          <button
            onClick={() => addChecklistItem(type)}
            className="w-full text-left text-xs text-[#b497a1] hover:text-[#8b6f79] px-2 py-2 transition-colors"
          >
            + Add item...
          </button>
        </div>
      </div>
    )
  }

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-xl text-[#a68592] animate-pulse">Loading...</div>
    </div>
  )

  const renderWeeklyNotes = (author: string) => {
    const notes = getWeeklyNotes(author)
    
    return (
      <div className="bg-[#f3e5ea] rounded-lg p-3 mb-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-medium text-[#8b6f79]">Weekly Notes</h3>
          <button
            onClick={() => addWeeklyNote(author)}
            className="text-xs text-[#a68592] hover:text-[#6f5460] transition-colors"
          >
            + Add note
          </button>
        </div>
        
        <div className="space-y-2 max-h-32 overflow-y-auto">
          {notes.map(note => (
            <div key={note.id} className="flex items-start gap-2 p-2 bg-[#fffaf6] rounded text-xs">
              <input
                type="checkbox"
                checked={note.seen}
                onChange={() => markNoteSeen(note)}
                className="w-3 h-3 mt-0.5 rounded border-gray-600 bg-[#f3e5ea] text-blue-500 focus:ring-blue-500 focus:ring-offset-0 shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${
                    note.author === 'jaclyn' ? 'bg-pink-900 text-pink-200' : 'bg-blue-900 text-blue-200'
                  }`}>
                    {note.author}
                  </span>
                  <span className="text-[#b497a1] text-xs">{formatNoteTime(note.created_at)}</span>
                  <button
                    onClick={() => deleteWeeklyNote(note.id)}
                    className="text-[#b497a1] hover:text-red-400 transition-colors ml-auto"
                    title="Delete note"
                  >
                    ×
                  </button>
                </div>
                <p className={`text-gray-200 text-xs leading-relaxed ${note.seen ? 'opacity-60' : ''}`}>
                  {note.content}
                </p>
              </div>
            </div>
          ))}
          {notes.length === 0 && (
            <div className="text-xs text-[#b497a1] italic py-2">No notes this week</div>
          )}
        </div>
      </div>
    )
  }

  const renderDailyDigest = () => {
    const categories = [
      { key: 'item_world', label: 'World', category: 'World', readKey: 'read_world' },
      { key: 'item_culture', label: 'Culture/Entrepreneurship/Streetwear', category: 'Culture', readKey: 'read_culture' },
      { key: 'item_prosports', label: 'Pro Sports (NBA/MLB/NFL)', category: 'Pro Sports', readKey: 'read_prosports' },
      { key: 'item_tampa', label: 'Tampa Local HS/MS Football & Baseball', category: 'Tampa Local', readKey: 'read_tampa' },
      { key: 'item_athlete', label: 'Athlete Development', category: 'Athlete Dev', readKey: 'read_athlete' }
    ]
    
    const filteredSavedItems = savedFilter === 'All' 
      ? savedDigestItems 
      : savedDigestItems.filter(item => item.category === savedFilter)
    
    // Filter out read items if hideRead is enabled
    const visibleCategories = hideRead && dailyDigest 
      ? categories.filter(({ readKey }) => !dailyDigest[readKey as keyof typeof dailyDigest])
      : categories
    
    return (
      <div className="space-y-3 md:space-y-6">
        {/* Today's RSS Digest */}
        <div className="bg-[#fffaf6] rounded-xl p-3 md:p-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-[#6f5460]">Daily Digest</h2>
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 text-xs text-[#a68592]">
                <input
                  type="checkbox"
                  checked={hideRead}
                  onChange={(e) => setHideRead(e.target.checked)}
                  className="w-3 h-3 rounded border-gray-600 bg-[#f3e5ea] text-blue-500 focus:ring-blue-500 focus:ring-offset-0"
                />
                Hide Read
              </label>
              <div className="text-xs text-[#a68592]">
                {dailyDigest ? formatDateNY(dailyDigest.date) : 'Loading...'}
              </div>
            </div>
          </div>

          {dailyDigest ? (
            <div className="space-y-3">
              {visibleCategories.map(({ key, label, category, readKey }) => {
                const text = dailyDigest[key as keyof typeof dailyDigest] as string
                const isRead = dailyDigest[readKey as keyof typeof dailyDigest] as boolean
                return (
                  <div key={key} className="flex items-start gap-3 p-3 bg-[#f3e5ea] rounded-lg">
                    <input
                      type="checkbox"
                      checked={isRead}
                      onChange={(e) => markDigestItemRead(category, e.target.checked)}
                      className="w-4 h-4 mt-1 rounded border-gray-600 bg-[#fffaf6] text-green-500 focus:ring-green-500 focus:ring-offset-0 shrink-0"
                      title="Mark as read"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-[#a68592] mb-1 font-medium">{label}</div>
                      <div className="text-gray-200 text-sm leading-relaxed">{text}</div>
                    </div>
                    <button
                      onClick={() => saveDigestItem(text, category)}
                      className="text-yellow-500 hover:text-yellow-400 transition-colors p-1 shrink-0"
                      title={`Save ${category} item`}
                    >
                      ⭐
                    </button>
                  </div>
                )
              })}
              {visibleCategories.length === 0 && hideRead && (
                <div className="text-center text-[#a68592] py-4">
                  <div className="text-sm">All items marked as read</div>
                  <div className="text-xs mt-1">Uncheck "Hide Read" to see them</div>
                </div>
              )}
            </div>
          ) : (
            <div className="text-center text-[#a68592] py-8">
              <div className="text-sm">Digest generates daily at 5:00 AM ET</div>
              <div className="text-xs mt-1">Next update: {new Date().toLocaleDateString('en-US', { weekday: 'long' })}</div>
            </div>
          )}
        </div>

        {/* Saved Items */}
        {savedDigestItems.length > 0 && (
          <div className="bg-[#fffaf6] rounded-xl p-3 md:p-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-md font-bold text-[#6f5460]">Saved</h3>
              <select
                value={savedFilter}
                onChange={(e) => setSavedFilter(e.target.value)}
                className="bg-[#f3e5ea] text-[#6f5460] rounded px-2 py-1 text-xs border border-[#e4cfd7] outline-none"
              >
                <option value="All">All Categories</option>
                <option value="World">World</option>
                <option value="Culture">Culture</option>
                <option value="Pro Sports">Pro Sports</option>
                <option value="Tampa Local">Tampa Local</option>
                <option value="Athlete Dev">Athlete Dev</option>
              </select>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto">
              {filteredSavedItems.map(item => (
                <div key={item.id} className="p-3 bg-[#f3e5ea] rounded-lg">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <span className="text-xs text-blue-400 font-medium">{item.category}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[#b497a1]">
                        {new Date(item.date_saved).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </span>
                      <button
                        onClick={() => deleteSavedItem(item.id)}
                        className="text-[#b497a1] hover:text-red-400 transition-colors"
                        title="Delete saved item"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                  <div className="text-gray-200 text-sm leading-relaxed">{item.text}</div>
                </div>
              ))}
              {filteredSavedItems.length === 0 && (
                <div className="text-center text-[#b497a1] py-4 text-sm">
                  No saved items in {savedFilter === 'All' ? 'any category' : savedFilter}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Existing Task Checklist */}
        {renderChecklist('daily-digest', 'Task Checklist')}
      </div>
    )
  }

  const renderSendOuts = () => {
    const recipients = [
      { key: 'message_stryker', label: 'Stryker', category: 'Stryker', sentKey: 'sent_stryker' },
      { key: 'message_jet', label: 'Jet', category: 'Jet', sentKey: 'sent_jet' },
      { key: 'message_parents', label: 'Parents', category: 'Parents', sentKey: 'sent_parents' },
      { key: 'message_friends', label: 'Friends/Family', category: 'Friends', sentKey: 'sent_friends' }
    ]
    
    // Only show recipients that have messages for today
    const activeRecipients = recipients.filter(({ key }) => 
      sendOuts && sendOuts[key as keyof typeof sendOuts]
    )
    
    // Filter out sent messages if hideSent is enabled
    const visibleRecipients = hideSent && sendOuts 
      ? activeRecipients.filter(({ sentKey }) => !sendOuts[sentKey as keyof typeof sendOuts])
      : activeRecipients
    
    return (
      <div className="space-y-3 md:space-y-6">
        {/* Today's Send Outs */}
        <div className="bg-[#fffaf6] rounded-xl p-3 md:p-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-[#6f5460]">Send Outs</h2>
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 text-xs text-[#a68592]">
                <input
                  type="checkbox"
                  checked={hideSent}
                  onChange={(e) => setHideSent(e.target.checked)}
                  className="w-3 h-3 rounded border-gray-600 bg-[#f3e5ea] text-blue-500 focus:ring-blue-500 focus:ring-offset-0"
                />
                Hide Sent
              </label>
              <div className="text-xs text-[#a68592]">
                {sendOuts ? formatDateNY(sendOuts.date) : 'Loading...'}
              </div>
            </div>
          </div>

          {sendOuts ? (
            <div className="space-y-3">
              {visibleRecipients.map(({ key, label, category, sentKey }) => {
                const text = sendOuts[key as keyof typeof sendOuts] as string
                const isSent = sendOuts[sentKey as keyof typeof sendOuts] as boolean
                return (
                  <div key={key} className="flex items-start gap-3 p-3 bg-[#f3e5ea] rounded-lg">
                    <input
                      type="checkbox"
                      checked={isSent}
                      onChange={(e) => markSendOutSent(category.toLowerCase(), e.target.checked)}
                      className="w-4 h-4 mt-1 rounded border-gray-600 bg-[#fffaf6] text-green-500 focus:ring-green-500 focus:ring-offset-0 shrink-0"
                      title="Mark as sent"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-[#a68592] mb-1 font-medium">{label}</div>
                      <div className="text-gray-200 text-sm leading-relaxed">{text}</div>
                    </div>
                    <button
                      onClick={() => saveSendOutMessage(text, category)}
                      className="text-yellow-500 hover:text-yellow-400 transition-colors p-1 shrink-0"
                      title={`Save ${category} message`}
                    >
                      ⭐
                    </button>
                  </div>
                )
              })}
              {visibleRecipients.length === 0 && activeRecipients.length > 0 && hideSent && (
                <div className="text-center text-[#a68592] py-4">
                  <div className="text-sm">All messages marked as sent</div>
                  <div className="text-xs mt-1">Uncheck "Hide Sent" to see them</div>
                </div>
              )}
              {activeRecipients.length === 0 && (
                <div className="text-center text-[#a68592] py-8">
                  <div className="text-sm">No messages scheduled for today</div>
                  <div className="text-xs mt-1">Messages generate weekdays at 5:00 AM ET</div>
                </div>
              )}
            </div>
          ) : (
            <div className="text-center text-[#a68592] py-8">
              <div className="text-sm">Messages generate weekdays at 5:00 AM ET</div>
              <div className="text-xs mt-1">Next generation: Monday morning</div>
            </div>
          )}
        </div>

        {/* Saved Messages */}
        {savedSendOuts.length > 0 && (
          <div className="bg-[#fffaf6] rounded-xl p-3 md:p-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-md font-bold text-[#6f5460]">Saved</h3>
              <div className="text-xs text-[#a68592]">{savedSendOuts.length} saved messages</div>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto">
              {savedSendOuts.map(item => (
                <div key={item.id} className="p-3 bg-[#f3e5ea] rounded-lg">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <span className="text-xs text-purple-400 font-medium">{item.category}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[#b497a1]">
                        {new Date(item.date_saved).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </span>
                      <button
                        onClick={() => deleteSavedSendOut(item.id)}
                        className="text-[#b497a1] hover:text-red-400 transition-colors"
                        title="Delete saved message"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                  <div className="text-gray-200 text-sm leading-relaxed">{item.text}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Existing Task Checklist */}
        {renderChecklist('send-outs', 'Task Checklist')}
      </div>
    )
  }

  const renderThumbEquity = () => {
    const completedCount = thumbEquityItems.filter(i => i.completed).length
    const totalCount = thumbEquityItems.length

    // Upgrade 3: Sort accounts — story-tap first, then by category priority (Relationship > Discovery > Community)
    const categoryOrder: Record<string, number> = { Relationship: 0, Discovery: 1, Community: 2 }
    const sortedItems = [...thumbEquityItems].sort((a, b) => {
      if (a.is_story_tap !== b.is_story_tap) return a.is_story_tap ? -1 : 1
      return (categoryOrder[a.category] ?? 3) - (categoryOrder[b.category] ?? 3)
    })

    const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
    const isToday = selectedDate === todayStr
    const dateLabel = new Date(selectedDate + 'T12:00:00').toLocaleDateString('en-US', {
      weekday: 'short', month: 'short', day: 'numeric',
    })

    const navigateDate = (direction: 'prev' | 'next') => {
      const d = new Date(selectedDate + 'T12:00:00')
      d.setDate(d.getDate() + (direction === 'prev' ? -1 : 1))
      setSelectedDate(d.toISOString().slice(0, 10))
    }

    // Weekly tips pool for Monday pulse
    const weeklyTips = [
      "Ask a question in every comment this week \u2014 questions get 2x more replies",
      "Focus on Story replies this week \u2014 DM conversations are where real relationships form",
      "Try engaging with people who commented on your Discovery accounts \u2014 find your people in the wild",
      "This week, try leaving your comment within 30 minutes of someone posting \u2014 early comments get more visibility",
      "Pick one Relationship account and have a genuine DM conversation this week",
      "Save-worthy content > likes. If you post this week, make it something parents would bookmark",
      "Check if any of yesterday\u2019s comments got replies \u2014 closing the loop is what builds loyalty",
      "Try tagging a friend in one of your comments this week \u2014 cross-pollination grows communities",
      "This week, focus quality over quantity. One great conversation > five generic comments",
      "Look at which accounts engage back with you \u2014 those are your future collaborators",
    ]

    const categoryBadge = (cat: string) => {
      switch (cat) {
        case 'Relationship': return <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300">🔵 Relationship</span>
        case 'Discovery': return <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-yellow-500/20 text-yellow-300">🟡 Discovery</span>
        case 'Community': return <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-green-500/20 text-green-300">🟢 Community</span>
        default: return <span className="text-xs text-[#a68592]">{cat}</span>
      }
    }

    const renderAccountCard = (item: ThumbEquityItem) => (
      <div
        key={item.id}
        className={`p-3 rounded-lg border transition-all ${
          item.completed
            ? 'bg-[#0d1117]/50 border-[#e4cfd7]/50 opacity-60'
            : 'bg-[#0d1117] border-[#e4cfd7] hover:border-teal-500/40'
        }`}
      >
        <div className="flex items-start gap-3">
          <input
            type="checkbox"
            checked={item.completed}
            onChange={() => toggleThumbEquityItem(item.id, !item.completed)}
            className="w-5 h-5 mt-0.5 rounded border-gray-600 bg-[#f3e5ea] text-teal-500 focus:ring-teal-500 focus:ring-offset-0 shrink-0"
          />
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {categoryBadge(item.category)}
              {item.is_story_tap && (
                <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 animate-pulse">
                  👀 Story first
                </span>
              )}
              <a
                href={item.instagram_link}
                target="_blank"
                rel="noopener noreferrer"
                className={`font-medium hover:underline ${
                  item.completed ? 'line-through text-[#b497a1]' : 'text-teal-400 hover:text-teal-300'
                }`}
              >
                {item.handle}
              </a>
              {item.niche && (
                <span className="text-xs text-[#b497a1] bg-gray-800 px-1.5 py-0.5 rounded">{item.niche}</span>
              )}
              {item.follower_count && (
                <span className="text-xs text-[#b497a1]">{item.follower_count}</span>
              )}
            </div>
            <div className={`text-sm ${item.completed ? 'line-through text-gray-600' : 'text-[#8b6f79]'}`}>
              {item.primary_comment}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => { navigator.clipboard.writeText(item.primary_comment); }}
                className="text-xs text-[#a68592] hover:text-teal-400 transition-colors"
              >
                📋 Copy
              </button>
              {item.backup_comment && (
                <button
                  onClick={() => setExpandedBackup(prev => ({ ...prev, [item.id]: !prev[item.id] }))}
                  className="text-xs text-[#b497a1] hover:text-[#8b6f79] transition-colors"
                >
                  {expandedBackup[item.id] ? 'hide backup' : 'show backup'}
                </button>
              )}
            </div>
            {expandedBackup[item.id] && item.backup_comment && (
              <div className="text-sm text-[#a68592] italic border-l-2 border-[#e4cfd7] pl-2">
                {item.backup_comment}
                <button
                  onClick={() => { navigator.clipboard.writeText(item.backup_comment!); }}
                  className="ml-2 text-xs text-[#b497a1] hover:text-teal-400"
                >
                  📋
                </button>
              </div>
            )}
            {/* Screenshot upload + caption paste section */}
            {!item.completed && (
              <div className="mt-2 space-y-2">

                {/* Primary: Screenshot upload */}
                <div>
                  {!uploadedImages[item.id] ? (
                    <label className="flex items-center gap-2 cursor-pointer text-xs text-[#b497a1] hover:text-teal-400 transition-colors">
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleScreenshotUpload(e, item.id)}
                      />
                      📸 upload screenshot to get a real comment
                    </label>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <img
                          src={uploadedImages[item.id].preview}
                          alt="Post screenshot"
                          className="w-12 h-12 object-cover rounded-lg border border-[#e4cfd7]"
                        />
                        <div className="flex-1 text-xs text-[#a68592]">Screenshot ready</div>
                        <button
                          onClick={() => setUploadedImages(prev => { const n = {...prev}; delete n[item.id]; return n })}
                          className="text-xs text-gray-600 hover:text-red-400"
                        >
                          ✕
                        </button>
                      </div>
                      <button
                        onClick={() => generateCommentFromImage(item)}
                        disabled={generatingComment[item.id]}
                        className="text-xs px-3 py-1.5 bg-teal-600/20 text-teal-400 border border-teal-500/30 rounded-lg hover:bg-teal-600/30 disabled:opacity-40 disabled:cursor-not-allowed transition-colors w-full"
                      >
                        {generatingComment[item.id] ? 'Reading post...' : '✨ Generate comment'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Generated comment result */}
                {generatedComments[item.id] && (
                  <div className="p-2 bg-teal-900/20 border border-teal-500/20 rounded-lg space-y-1">
                    <div className="text-xs text-teal-400/70">✨ Based on their post:</div>
                    <div className="text-sm text-gray-200">{generatedComments[item.id]}</div>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => navigator.clipboard.writeText(generatedComments[item.id])}
                        className="text-xs text-[#a68592] hover:text-teal-400 transition-colors"
                      >
                        📋 Copy
                      </button>
                      <button
                        onClick={() => {
                          setGeneratedComments(prev => { const n = {...prev}; delete n[item.id]; return n })
                          setUploadedImages(prev => { const n = {...prev}; delete n[item.id]; return n })
                        }}
                        className="text-xs text-gray-600 hover:text-[#a68592] transition-colors"
                      >
                        Try again
                      </button>
                    </div>
                  </div>
                )}

                {/* Secondary: Manual caption paste (collapsible fallback) */}
                <div>
                  <button
                    onClick={() => setCaptionExpanded(prev => ({ ...prev, [item.id]: !prev[item.id] }))}
                    className="text-xs text-gray-600 hover:text-[#b497a1] transition-colors"
                  >
                    {captionExpanded[item.id] ? '▲ hide' : '✏️ paste caption instead'}
                  </button>
                  {captionExpanded[item.id] && (
                    <div className="mt-2 space-y-2">
                      <textarea
                        value={captionInputs[item.id] || ''}
                        onChange={(e) => setCaptionInputs(prev => ({ ...prev, [item.id]: e.target.value }))}
                        placeholder="Paste their caption here..."
                        rows={3}
                        className="w-full text-xs bg-[#f3e5ea] border border-[#e4cfd7] rounded-lg p-2 text-[#8b6f79] placeholder-gray-600 resize-none focus:outline-none focus:border-teal-500/50"
                      />
                      <button
                        onClick={() => generateCommentFromCaption(item)}
                        disabled={!captionInputs[item.id]?.trim() || generatingComment[item.id]}
                        className="text-xs px-3 py-1.5 bg-teal-600/20 text-teal-400 border border-teal-500/30 rounded-lg hover:bg-teal-600/30 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        {generatingComment[item.id] ? 'Generating...' : '✨ Generate comment'}
                      </button>
                    </div>
                  )}
                </div>

              </div>
            )}
          </div>
        </div>
      </div>
    )

    if (thumbEquityLoading) {
      return (
        <div className="bg-[#fffaf6] rounded-xl p-6 text-center">
          <div className="text-[#a68592] animate-pulse">Loading Thumb Equity...</div>
        </div>
      )
    }

    if (thumbEquityItems.length === 0) {
      return (
        <div className="space-y-4">
          {/* Show Yesterday's Threads even when no today tasks */}
          {yesterdayThreads.length > 0 && (() => {
            const visibleThreads = yesterdayThreads.filter(t => !dismissedThreads.has(t.id))
            if (visibleThreads.length === 0) return null
            return (
              <div className="bg-[#f3e5ea]/50 border-l-2 border-amber-500/40 rounded-lg p-3 space-y-2">
                <button
                  onClick={() => setYesterdayExpanded(!yesterdayExpanded)}
                  className="flex items-center justify-between w-full text-left"
                >
                  <span className="text-sm font-medium text-[#8b6f79]">
                    💬 Check Yesterday&apos;s Replies
                    <span className="ml-2 text-xs bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded-full">{visibleThreads.length}</span>
                  </span>
                  <span className="text-[#b497a1] text-xs">{yesterdayExpanded ? '▲' : '▼'}</span>
                </button>
                {yesterdayExpanded && (
                  <div className="space-y-1.5 pt-1">
                    {visibleThreads.map(t => (
                      <div key={t.id} className="flex items-center gap-2 text-sm">
                        <a href={t.instagram_link} target="_blank" rel="noopener noreferrer" className="text-teal-400 hover:underline shrink-0">{t.handle}</a>
                        {categoryBadge(t.category)}
                        <span className="text-[#b497a1] truncate flex-1">{t.primary_comment.length > 60 ? t.primary_comment.slice(0, 60) + '...' : t.primary_comment}</span>
                        <button onClick={() => setDismissedThreads(prev => { const next = new Set(Array.from(prev)); next.add(t.id); return next })} className="text-xs text-[#b497a1] hover:text-green-400 shrink-0">✓ Checked</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })()}
          <div className="bg-[#fffaf6] rounded-xl p-6 text-center space-y-2">
            <div className="text-2xl">👍</div>
            <div className="text-[#8b6f79] font-medium">No engagement tasks for today</div>
            <div className="text-[#b497a1] text-sm">Tasks are generated automatically M-F at 6 AM ET</div>
          </div>
        </div>
      )
    }

    return (
      <div className="bg-[#fffaf6] rounded-xl p-3 md:p-4 space-y-4">
        {/* Upgrade 2: Yesterday's Threads */}
        {yesterdayThreads.length > 0 && (() => {
          const visibleThreads = yesterdayThreads.filter(t => !dismissedThreads.has(t.id))
          if (visibleThreads.length === 0) return null
          return (
            <div className="bg-[#f3e5ea]/50 border-l-2 border-amber-500/40 rounded-lg p-3 space-y-2">
              <button
                onClick={() => setYesterdayExpanded(!yesterdayExpanded)}
                className="flex items-center justify-between w-full text-left"
              >
                <span className="text-sm font-medium text-[#8b6f79]">
                  💬 Check Yesterday&apos;s Replies
                  <span className="ml-2 text-xs bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded-full">{visibleThreads.length}</span>
                </span>
                <span className="text-[#b497a1] text-xs">{yesterdayExpanded ? '▲' : '▼'}</span>
              </button>
              {yesterdayExpanded && (
                <div className="space-y-1.5 pt-1">
                  {visibleThreads.map(t => (
                    <div key={t.id} className="flex items-center gap-2 text-sm">
                      <a href={t.instagram_link} target="_blank" rel="noopener noreferrer" className="text-teal-400 hover:underline shrink-0">{t.handle}</a>
                      {categoryBadge(t.category)}
                      <span className="text-[#b497a1] truncate flex-1">{t.primary_comment.length > 60 ? t.primary_comment.slice(0, 60) + '...' : t.primary_comment}</span>
                      <button onClick={() => setDismissedThreads(prev => { const next = new Set(Array.from(prev)); next.add(t.id); return next })} className="text-xs text-[#b497a1] hover:text-green-400 shrink-0">✓ Checked</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })()}

        {/* Upgrade 5: Monday Weekly Pulse */}
        {weeklyPulse && !weeklyPulseDismissed && (
          <div className="bg-gradient-to-r from-teal-900/30 to-blue-900/30 border border-teal-500/20 rounded-lg p-4 relative">
            <button
              onClick={() => setWeeklyPulseDismissed(true)}
              className="absolute top-2 right-2 text-[#b497a1] hover:text-[#8b6f79] text-sm"
            >
              ✕
            </button>
            <div className="space-y-2">
              <div className="text-sm font-semibold text-gray-200">📊 Last Week&apos;s Pulse</div>
              <div className="h-px bg-teal-500/20" />
              <div className="text-sm text-[#8b6f79]">
                Engaged: <span className="text-[#6f5460] font-medium">{weeklyPulse.completed}/{weeklyPulse.total}</span> accounts <span className="text-[#a68592]">({weeklyPulse.rate}%)</span>
              </div>
              <div className="text-sm text-[#8b6f79]">
                Strongest: <span className="text-[#6f5460] font-medium">{weeklyPulse.strongestPool}</span> pool <span className="text-[#a68592]">({weeklyPulse.strongestRate}% completion)</span>
              </div>
              {weeklyPulse.repeatConnections.length > 0 && (
                <div className="text-sm text-[#8b6f79]">
                  Repeat connections: <span className="text-teal-400">{weeklyPulse.repeatConnections.join(', ')}</span>
                </div>
              )}
              <div className="text-sm text-[#a68592] italic mt-1">
                💡 {weeklyTips[Math.floor(new Date().getTime() / (1000 * 60 * 60 * 24 * 7)) % weeklyTips.length]}
              </div>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-gray-200">
              👍 Thumb Equity — {dateLabel}
            </h2>
            <div className="text-sm text-[#a68592] mt-0.5">
              {completedCount}/{totalCount} complete
            </div>
          </div>
          <button
            onClick={fetchThumbEquity}
            className="text-[#a68592] hover:text-gray-200 text-sm px-2 py-1 rounded hover:bg-[#0d1117] transition-colors"
          >
            ↻ Refresh
          </button>
        </div>

        {/* Progress bar */}
        <div className="w-full bg-gray-800 rounded-full h-2">
          <div
            className="bg-teal-500 h-2 rounded-full transition-all duration-300"
            style={{ width: totalCount > 0 ? `${(completedCount / totalCount) * 100}%` : '0%' }}
          />
        </div>

        {/* Date navigator */}
        <div className="flex items-center justify-center gap-3">
          <button
            onClick={() => navigateDate('prev')}
            className="text-[#a68592] hover:text-teal-400 transition-colors text-lg px-1"
          >
            ‹
          </button>
          <span className="text-[#8b6f79] text-sm font-medium">
            {dateLabel}
          </span>
          {isToday ? (
            <span className="text-xs bg-teal-500/20 text-teal-400 px-2 py-0.5 rounded-full font-medium">
              Today
            </span>
          ) : (
            <button
              onClick={() => setSelectedDate(todayStr)}
              className="text-xs text-[#a68592] hover:text-teal-400 transition-colors px-2 py-0.5"
            >
              Today
            </button>
          )}
          <button
            onClick={() => navigateDate('next')}
            disabled={isToday}
            className={`text-lg px-1 transition-colors ${isToday ? 'text-gray-600 cursor-not-allowed' : 'text-[#a68592] hover:text-teal-400'}`}
          >
            ›
          </button>
        </div>

        {/* No data message for past days */}
        {totalCount === 0 && !thumbEquityLoading && (
          <div className="text-center text-[#b497a1] text-sm py-4">
            No engagement data for {dateLabel}
          </div>
        )}

        {/* Account cards — story-tap accounts first with badges, sorted by category */}
        <div className="space-y-2">
          {sortedItems.map(renderAccountCard)}
        </div>
      </div>
    )
  }

  const renderWeeklyBoard = (board: 'jaclyn' | 'river') => (
    <div className="bg-[#fffaf6] rounded-xl p-3 md:p-4">
      <div className="flex items-center justify-between mb-3 md:mb-4">
        <h2 className="text-base md:text-lg font-bold text-[#6f5460] capitalize">{board}</h2>
        <div className="flex items-center gap-2 md:gap-3">
          <div className="flex items-center gap-1 md:gap-2">
            <button
              onClick={() => navigateWeek('prev')}
              className="text-[#a68592] hover:text-[#6f5460] transition-colors p-1"
              title="Previous week"
            >
              ◀
            </button>
            <span 
              className="text-xs md:text-sm text-[#a68592] cursor-pointer hover:text-[#6f5460] transition-colors" 
              onClick={goToCurrentWeek}
              title="Go to current week"
            >
              {weekRange}
            </span>
            <button
              onClick={() => navigateWeek('next')}
              className="text-[#a68592] hover:text-[#6f5460] transition-colors p-1"
              title="Next week"
            >
              ▶
            </button>
            <button
              onClick={goToCurrentWeek}
              className="text-xs text-[#a68592] hover:text-[#6f5460] transition-colors px-2 py-1 rounded"
              title="Go to current week"
            >
              Today
            </button>
          </div>
          <button
            onClick={() => toggleHideCompleted(board)}
            className="text-xs text-[#a68592] hover:text-[#6f5460] transition-colors"
          >
            {hideCompleted[board] ? 'Show' : 'Hide'} completed
          </button>
        </div>
      </div>


      {/* Weekly Notes Section */}
      {renderWeeklyNotes(board)}

      <div className="space-y-2 md:space-y-3">
        {DAYS.map(day => {
          const isOverflow = day === 'overflow'
          const dayIndex = ['monday','tuesday','wednesday','thursday','friday','saturday','sunday'].indexOf(day)
          const dateForDay = !isOverflow && dayIndex !== -1 ? weekDates[dayIndex] : null
          const tasksForDay = boardTasks(board, day)
          const isCollapsed = collapsed[`${board}-${day}`]

          return (
            <div key={day} className="bg-[#f3e5ea] rounded-lg overflow-hidden">
              <button
                onClick={() => toggleCollapse(`${board}-${day}`)}
                className="w-full flex items-center justify-between p-2 md:p-3 hover:bg-[#ecd8e1] transition-colors"
              >
                <div className="text-left">
                  <div className="font-medium text-[#6f5460] text-xs md:text-sm">{DAY_LABELS[day]}</div>
                  {dateForDay && (
                    <div className="text-xs text-[#a68592]">
                      {dateForDay.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#b497a1]">{tasksForDay.length}</span>
                  <span className={`transition-transform ${isCollapsed ? 'rotate-180' : ''}`}>▼</span>
                </div>
              </button>

              {!isCollapsed && (
                <div className="px-2 md:px-3 pb-2 md:pb-3 space-y-1 md:space-y-2" data-drop-day={day}>
                  {tasksForDay.map(task => (
                    <div
                      key={task.id}
                      data-task-id={task.id}
                      data-day={day}
                      className={`group relative flex items-center gap-2 md:gap-3 p-1 md:p-2 hover:bg-[#252545] rounded-lg transition-colors ${
                        task.title.startsWith('Instagram Engagement') ? 'border-l-2 border-teal-500' : ''
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={task.completed}
                        onChange={() => toggleComplete(task)}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        className="w-4 h-4 rounded border-gray-600 bg-[#f3e5ea] text-blue-500 focus:ring-blue-500 focus:ring-offset-0"
                      />
                      <div 
                        className="text-[#b497a1] hover:text-[#8b6f79] cursor-grab active:cursor-grabbing px-1 text-xs select-none"
                        onPointerDown={(e) => handleTaskPointerDown(e, task)}
                        onPointerMove={handleTaskPointerMove}
                        onPointerUp={handleTaskPointerUp}
                        style={{ touchAction: 'none' }}
                        title="Drag to move"
                      >
                        ⋮⋮
                      </div>
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        {task.priority !== 'none' && (
                          <div className={`w-2 h-2 rounded-full ${PRIORITY_COLORS[task.priority]}`} />
                        )}
                        <div className="flex-1">
                          <span
                            onClick={() => {
                              if (task.title.startsWith('Instagram Engagement')) {
                                // Parse the date from the task title e.g. "Instagram Engagement - Apr 3"
                                const titleMatch = task.title.match(/Instagram Engagement - (.+)/)
                                if (titleMatch) {
                                  const parsedDate = new Date(titleMatch[1] + ' 2026')
                                  if (!isNaN(parsedDate.getTime())) {
                                    const yyyy = parsedDate.getFullYear()
                                    const mm = String(parsedDate.getMonth() + 1).padStart(2, '0')
                                    const dd = String(parsedDate.getDate()).padStart(2, '0')
                                    setSelectedDate(`${yyyy}-${mm}-${dd}`)
                                  }
                                }
                                setActiveTab('thumb-equity')
                              } else {
                                setEditingTask(task)
                              }
                            }}
                            className={`text-xs md:text-sm cursor-pointer block ${
                              task.completed ? 'line-through text-[#b497a1]' : 'text-gray-200'
                            }`}
                          >
                            {task.title.startsWith('Instagram Engagement') ? `👍 ${task.title}` : task.title}
                          </span>
                          {task.notes && (
                            <div className="text-xs text-[#a68592] mt-1 break-all">
                              {task.notes.split(' ').map((word, index) => {
                                const isUrl = word.startsWith('http://') || word.startsWith('https://')
                                if (isUrl) {
                                  return (
                                    <a
                                      key={index}
                                      href={word}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-blue-400 hover:text-blue-300 underline cursor-pointer"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      {word}
                                    </a>
                                  )
                                }
                                return <span key={index}>{word} </span>
                              })}
                            </div>
                          )}
                        </div>
                        {task.folder && (
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: folders.find(f => f.name === task.folder)?.color }}
                          />
                        )}
                      </div>
                      <button
                        onClick={() => deleteTask(task.id)}
                        className="opacity-0 group-hover:opacity-100 text-[#b497a1] hover:text-red-400 transition-all p-1 shrink-0"
                        title="Delete task"
                      >
                        🗑️
                      </button>
                    </div>
                  ))}
                  <button
                    onClick={() => addTask(board, day)}
                    className="text-xs text-[#b497a1] hover:text-[#8b6f79] px-2 py-1 transition-colors"
                  >
                    + Add item...
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )

  const renderGroceryList = () => {
    const stores: Array<{ key: 'costco' | 'publix' | 'random'; label: string; color: string }> = [
      { key: 'costco', label: 'Costco', color: '#dc2626' },
      { key: 'publix', label: 'Publix', color: '#16a34a' },
      { key: 'random', label: 'Random', color: '#2563eb' }
    ]

    return (
      <div>
        {/* Header with toggle */}
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-bold text-[#6f5460]">Grocery List</h2>
          <button
            onClick={toggleHideCheckedGrocery}
            className="text-xs text-[#a68592] hover:text-[#6f5460] transition-colors"
          >
            {hideCheckedGrocery ? 'Show' : 'Hide'} checked
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
        {stores.map(store => (
          <div key={store.key} className="bg-[#fffaf6] rounded-xl p-4 h-fit">
            <div className="flex items-center gap-2 mb-4">
              <div 
                className="w-3 h-3 rounded-full" 
                style={{ backgroundColor: store.color }}
              />
              <h3 className="text-lg font-bold text-[#6f5460]">{store.label}</h3>
              <span className="text-sm text-[#a68592]">
                ({getGroceryItemsByStore(store.key).length})
              </span>
            </div>

            <div className="space-y-2 mb-4" data-grocery-drop-store={store.key}>
              {getGroceryItemsByStore(store.key).map(item => (
                <div 
                  key={item.id}
                  data-grocery-item-id={item.id}
                  className="group flex items-center gap-3 p-2 hover:bg-[#f3e5ea] rounded-lg transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) => toggleGroceryItemChecked(item.id, e.target.checked)}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    className="w-4 h-4 rounded border-gray-600 bg-[#f3e5ea] text-blue-500 focus:ring-blue-500 focus:ring-offset-0"
                  />
                  <div 
                    className="text-[#b497a1] hover:text-[#8b6f79] cursor-grab active:cursor-grabbing px-1 text-xs select-none"
                    onPointerDown={(e) => handleGroceryPointerDown(e, item)}
                    onPointerMove={handleGroceryPointerMove}
                    onPointerUp={handleGroceryPointerUp}
                    style={{ touchAction: 'none' }}
                    title="Drag to move"
                  >
                    ⋮⋮
                  </div>
                  <span
                    className={`flex-1 text-sm ${
                      item.checked ? 'line-through text-[#b497a1]' : 'text-gray-200'
                    }`}
                  >
                    {item.text}
                  </span>
                  <button
                    onClick={() => deleteGroceryItem(item.id)}
                    className="opacity-0 group-hover:opacity-100 text-[#b497a1] hover:text-red-400 transition-all p-1"
                    title="Delete item"
                  >
                    🗑️
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Add item..."
                className="flex-1 px-3 py-2 bg-[#f3e5ea] border border-gray-600 rounded-lg text-[#6f5460] text-sm focus:outline-none focus:border-blue-500"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const target = e.target as HTMLInputElement
                    addGroceryItem(store.key, target.value)
                    target.value = ''
                  }
                }}
              />
              <button
                onClick={(e) => {
                  const input = e.currentTarget.previousElementSibling as HTMLInputElement
                  addGroceryItem(store.key, input.value)
                  input.value = ''
                }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-[#6f5460] rounded-lg text-sm font-medium transition-colors"
              >
                Add
              </button>
            </div>
          </div>
        ))}
        </div>
      </div>
    )
  }

  const renderIdeas = () => {
    // Get items for each list
    const getItemsByList = (listKey: IdeaItem['list_key']) => {
      const items = ideaItems.filter(item => item.list_key === listKey)
      return hideCompletedIdeas ? items.filter(item => !item.completed) : items
    }

    // Toggle completed state
    const toggleCompleteIdea = async (item: IdeaItem) => {
      const updated = !item.completed
      await supabase.from('ideas_items').update({ 
        completed: updated, 
        updated_at: new Date().toISOString() 
      }).eq('id', item.id)
      setIdeaItems(prev => prev.map(i => i.id === item.id ? { ...i, completed: updated } : i))
    }

    // Add new item
    const addIdea = async (listKey: IdeaItem['list_key'], text: string) => {
      if (!text.trim()) return
      
      // Get highest sort_order for this list
      const listItems = ideaItems.filter(item => item.list_key === listKey)
      const maxSort = listItems.length > 0 ? Math.max(...listItems.map(i => i.sort_order)) : 0
      
      const { data } = await supabase.from('ideas_items').insert({
        text: text.trim(),
        list_key: listKey,
        sort_order: maxSort + 1,
        completed: false
      }).select().single()
      
      if (data) {
        setIdeaItems(prev => [...prev, data])
      }
    }

    // Delete item
    const deleteIdea = async (itemId: number) => {
      if (!confirm('Delete this item?')) return
      await supabase.from('ideas_items').delete().eq('id', itemId)
      setIdeaItems(prev => prev.filter(item => item.id !== itemId))
    }

    // Update item order within same list (same pattern as grocery reorder)
    const updateIdeaOrder = async (draggedItem: IdeaItem, targetItem: IdeaItem) => {
      try {
        // Get all items in the same list, sorted by sort_order
        const listItems = ideaItems
          .filter(item => item.list_key === draggedItem.list_key)
          .sort((a, b) => a.sort_order - b.sort_order)
        
        // Remove dragged item from list
        const filteredItems = listItems.filter(item => item.id !== draggedItem.id)
        
        // Find where to insert the dragged item
        const targetIndex = filteredItems.findIndex(item => item.id === targetItem.id)
        const reorderedItems = [...filteredItems]
        reorderedItems.splice(targetIndex, 0, draggedItem)
        
        // Renumber all items to 1..N
        const updates = reorderedItems.map((item, index) => ({
          id: item.id,
          sort_order: index + 1
        }))
        
        // Batch update in Supabase
        for (const update of updates) {
          await supabase.from('ideas_items').update({ 
            sort_order: update.sort_order,
            updated_at: new Date().toISOString() 
          }).eq('id', update.id)
        }
        
        // Refresh UI by calling fetchData
        await fetchData(true)
      } catch (error) {
        console.error('Failed to update idea order:', error)
      }
    }

    // Move item between lists
    const moveIdeaBetweenLists = async (draggedItem: IdeaItem, newListKey: IdeaItem['list_key']) => {
      try {
        // Get highest sort_order for target list
        const targetListItems = ideaItems.filter(item => item.list_key === newListKey)
        const maxSort = targetListItems.length > 0 ? Math.max(...targetListItems.map(i => i.sort_order)) : 0
        
        // Update item's list_key and sort_order = max(sort_order in targetList) + 1
        await supabase.from('ideas_items').update({
          list_key: newListKey,
          sort_order: maxSort + 1,
          updated_at: new Date().toISOString()
        }).eq('id', draggedItem.id)
        
        // Refresh UI by calling fetchData
        await fetchData(true)
      } catch (error) {
        console.error('Failed to move idea between lists:', error)
      }
    }

    // Drag handlers (using same pattern as grocery drag/drop) - force rebuild
    const handleIdeaPointerDown = (e: React.PointerEvent, item: IdeaItem) => {
      if (draggedIdea) return
      
      const element = e.currentTarget as HTMLElement
      setDraggedIdea(item)
      setDraggedIdeaElement(element)
      element.style.opacity = '0.5'
      element.style.cursor = 'grabbing'
      element.style.pointerEvents = 'none' // Fix hit-test blocker
    }

    const handleIdeaPointerMove = (e: React.PointerEvent) => {
      if (!draggedIdea) return
      e.preventDefault()
    }

    const handleIdeaPointerUp = (e: React.PointerEvent) => {
      if (!draggedIdea || !draggedIdeaElement) return
      
      // Restore element style
      draggedIdeaElement.style.opacity = '1'
      draggedIdeaElement.style.cursor = 'grab'
      draggedIdeaElement.style.pointerEvents = 'auto' // Restore pointer events
      
      // Find drop target using document.elementFromPoint (same as grocery system)
      const elementBelow = document.elementFromPoint(e.clientX, e.clientY)
      const dropContainer = elementBelow?.closest('[data-ideas-drop-list]')
      
      let finalAction = 'none'
      
      if (dropContainer) {
        const targetListKey = dropContainer.getAttribute('data-ideas-drop-list') as IdeaItem['list_key']
        if (targetListKey && targetListKey !== draggedIdea.list_key) {
          // Moving to different list
          finalAction = 'move'
          moveIdeaBetweenLists(draggedIdea, targetListKey)
        } else if (targetListKey === draggedIdea.list_key) {
          // Reordering within same list - find target position
          const targetItem = elementBelow?.closest('[data-ideas-item-id]')
          if (targetItem) {
            const targetId = parseInt(targetItem.getAttribute('data-ideas-item-id') || '0')
            if (targetId !== draggedIdea.id) {
              const targetIdeaItem = ideaItems.find(item => item.id === targetId)
              if (targetIdeaItem) {
                finalAction = 'reorder'
                updateIdeaOrder(draggedIdea, targetIdeaItem)
              }
            }
          }
        }
      }
      
      setDraggedIdea(null)
      setDraggedIdeaElement(null)
    }

    // Toggle hide completed
    const toggleHideCompletedIdeas = () => {
      const newValue = !hideCompletedIdeas
      setHideCompletedIdeas(newValue)
      localStorage.setItem('hideCompletedIdeas', newValue.toString())
    }

    // Render individual list
    const renderIdeaList = (title: string, listKey: IdeaItem['list_key'], items: IdeaItem[]) => (
      <div className="bg-[#fffaf6] rounded-xl p-4 h-fit">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-[#6f5460]">{title}</h3>
          <span className="text-sm text-[#a68592]">({items.length})</span>
        </div>

        <div className="space-y-2 mb-4 min-h-[60px] pointer-events-auto" data-ideas-drop-list={listKey}>
          {items.map(item => (
            <div
              key={item.id}
              data-ideas-item-id={item.id}
              data-ideas-item-list={item.list_key}
              className="group flex items-center gap-3 p-2 hover:bg-[#f3e5ea] rounded-lg transition-colors"
            >
              <div 
                className="text-[#b497a1] hover:text-[#8b6f79] cursor-grab active:cursor-grabbing px-1 text-xs select-none"
                onPointerDown={(e) => handleIdeaPointerDown(e, item)}
                onPointerMove={handleIdeaPointerMove}
                onPointerUp={handleIdeaPointerUp}
                style={{ touchAction: 'none' }}
                title="Drag to move"
              >
                ⋮⋮
              </div>
              <input
                type="checkbox"
                checked={item.completed}
                onChange={() => toggleCompleteIdea(item)}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="w-4 h-4 rounded border-gray-600 bg-[#f3e5ea] text-blue-500 focus:ring-blue-500 focus:ring-offset-0"
              />
              <div className="flex-1 text-[#6f5460] text-sm">
                <span className={item.completed ? 'line-through text-[#a68592]' : ''}>
                  {item.text}
                </span>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  deleteIdea(item.id)
                }}
                className="opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-300 transition-all"
              >
                ✕
              </button>
            </div>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            placeholder={`Add ${title.toLowerCase()}...`}
            className="flex-1 px-3 py-2 bg-[#f3e5ea] border border-gray-600 rounded-lg text-[#6f5460] text-sm focus:outline-none focus:border-blue-500"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const target = e.target as HTMLInputElement
                addIdea(listKey, target.value)
                target.value = ''
              }
            }}
          />
          <button
            onClick={(e) => {
              const input = e.currentTarget.previousElementSibling as HTMLInputElement
              addIdea(listKey, input.value)
              input.value = ''
            }}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-[#6f5460] rounded-lg text-sm font-medium transition-colors"
          >
            Add
          </button>
        </div>
      </div>
    )

    return (
      <div>
        {/* Header with hide completed toggle */}
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-bold text-[#6f5460]">Ideas</h2>
          <button
            onClick={toggleHideCompletedIdeas}
            className="text-xs text-[#a68592] hover:text-[#6f5460] transition-colors"
          >
            {hideCompletedIdeas ? 'Show' : 'Hide'} completed
          </button>
        </div>

        {/* Grid layout: Ideas/Backlog on top, 5 Goals below */}
        <div className="space-y-6">
          {/* Top row: Ideas and Backlog */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
            {renderIdeaList('Ideas', 'ideas', getItemsByList('ideas'))}
            {renderIdeaList('Backlog (Someday To-Dos)', 'backlog', getItemsByList('backlog'))}
          </div>

          {/* Goals section */}
          <div>
            <h3 className="text-lg font-bold text-[#6f5460] mb-4">Goals</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
              {renderIdeaList('1 Month', 'goal_1m', getItemsByList('goal_1m'))}
              {renderIdeaList('3 Months', 'goal_3m', getItemsByList('goal_3m'))}
              {renderIdeaList('6 Months', 'goal_6m', getItemsByList('goal_6m'))}
              {renderIdeaList('1 Year', 'goal_1y', getItemsByList('goal_1y'))}
              {renderIdeaList('5 Years', 'goal_5y', getItemsByList('goal_5y'))}
            </div>
          </div>
        </div>
      </div>
    )
  }


  // ─── NUTRITION VIEW ──────────────────────────────────────────────────────────

  // ─── FINANCIAL VIEW ─────────────────────────────────────────────────────────
  const renderFinancialView = () => {
    const CORRECT_PIN = '500K'
    const FIN_CATEGORIES = ['00','01','02','03','04','05','06','07','08','09','Checking','MM']
    const ROW1 = FIN_CATEGORIES.slice(0, 6)
    const ROW2 = FIN_CATEGORIES.slice(6, 12)

    const unlock = () => {
      if (financialPinInput === CORRECT_PIN) {
        setFinancialLocked(false)
        setFinancialPinError(false)
        setFinancialPinInput('')
        fetchFinancialData()
      } else {
        setFinancialPinError(true)
        setFinancialPinInput('')
      }
    }

    const addFinCard = async (category: string) => {
      if (!newFinCardTitle.trim()) return
      const existing = financialCards.filter(c => c.category === category)
      const { data } = await supabase.from('financial_cards').insert({
        category,
        title: newFinCardTitle.trim(),
        notes: newFinCardNotes.trim() || null,
        sort_order: existing.length,
        completed: false
      }).select().single()
      if (data) setFinancialCards(prev => [...prev, data])
      setNewFinCardTitle('')
      setNewFinCardNotes('')
      setAddingFinancialCard(null)
    }

    const saveFinCard = async (card: FinancialCard) => {
      setFinancialCards(prev => prev.map(c => c.id === card.id ? card : c))
      await supabase.from('financial_cards').update({ title: card.title, notes: card.notes, category: card.category, completed: card.completed, updated_at: new Date().toISOString() }).eq('id', card.id)
      setEditingFinancialCard(null)
    }

    const deleteFinCard = async (id: number) => {
      setFinancialCards(prev => prev.filter(c => c.id !== id))
      await supabase.from('financial_cards').delete().eq('id', id)
      setEditingFinancialCard(null)
    }

    const moveFinCardUp = async (cards: FinancialCard[], ci: number) => {
      if (ci === 0) return
      const a = cards[ci - 1], b = cards[ci]
      const updates = [{...a, sort_order: b.sort_order}, {...b, sort_order: a.sort_order}]
      setFinancialCards(prev => prev.map(c => updates.find(u => u.id === c.id) || c))
      await Promise.all(updates.map(u => supabase.from('financial_cards').update({ sort_order: u.sort_order }).eq('id', u.id)))
    }

    const moveFinCardDown = async (cards: FinancialCard[], ci: number) => {
      if (ci === cards.length - 1) return
      const a = cards[ci], b = cards[ci + 1]
      const updates = [{...a, sort_order: b.sort_order}, {...b, sort_order: a.sort_order}]
      setFinancialCards(prev => prev.map(c => updates.find(u => u.id === c.id) || c))
      await Promise.all(updates.map(u => supabase.from('financial_cards').update({ sort_order: u.sort_order }).eq('id', u.id)))
    }

    // ── Passcode gate ──────────────────────────────────────────────────────────
    if (financialLocked) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-6">
          <div className="text-center">
            <div className="text-4xl mb-3">🔒</div>
            <h2 className="text-xl font-semibold text-[#3d2c2c]">Financial</h2>
            <p className="text-sm text-[#b8958a] mt-1">Enter your PIN to continue</p>
          </div>
          <div className="bg-[#fffdf9] rounded-2xl p-6 border border-[#f0d9d0] w-full max-w-xs space-y-4 shadow-sm">
            <input
              type="password"
              value={financialPinInput}
              onChange={e => { setFinancialPinInput(e.target.value); setFinancialPinError(false) }}
              onKeyDown={e => { if (e.key === 'Enter') unlock() }}
              placeholder="PIN"
              autoFocus
              className={`w-full text-center text-lg tracking-widest bg-[#fdf0ec] rounded-xl px-4 py-3 border outline-none transition-colors ${financialPinError ? 'border-red-400 text-red-500' : 'border-[#f0d9d0] text-[#3d2c2c] focus:border-[#e8917a]'}`}
            />
            {financialPinError && <p className="text-xs text-red-400 text-center">Incorrect PIN — try again</p>}
            <button onClick={unlock} className="w-full bg-[#e8917a] text-white text-sm rounded-xl py-2.5 hover:bg-[#d4745d] transition-colors font-medium">
              Unlock
            </button>
          </div>
        </div>
      )
    }

    // ── Unlocked view ──────────────────────────────────────────────────────────
    const renderCategoryColumn = (cat: string) => {
      const cards = financialCards.filter(c => c.category === cat).sort((a, b) => a.sort_order - b.sort_order)
      const isAdding = addingFinancialCard === cat
      const finCardKey = (id: number) => `financial-${id}`

      return (
        <div key={cat} className="bg-[#fffdf9] rounded-2xl p-3 border border-[#f0d9d0] flex flex-col min-w-0"
          onDragOver={e => { e.preventDefault() }}
          onDrop={async e => {
            e.preventDefault()
            if (draggingFinCardId === null) return
            const dragCard = financialCards.find(c => c.id === draggingFinCardId)
            if (!dragCard || dragCard.category === cat) return
            // Drop on column (not on a card) — append to bottom
            const catCards = financialCards.filter(c => c.category === cat).sort((a, b) => a.sort_order - b.sort_order)
            const newOrder = catCards.length
            setFinancialCards(prev => prev.map(c => c.id === draggingFinCardId ? { ...c, category: cat, sort_order: newOrder } : c))
            await supabase.from('financial_cards').update({ category: cat, sort_order: newOrder }).eq('id', draggingFinCardId)
            setDraggingFinCardId(null); setDragOverFinCardId(null)
          }}>
          {/* Category header */}
          <div className="flex items-center justify-between mb-2">
            {editingFinCatLabel === cat ? (
              <input
                autoFocus
                value={finCatLabelDraft}
                onChange={e => setFinCatLabelDraft(e.target.value)}
                onBlur={async () => {
                  const trimmed = finCatLabelDraft.trim()
                  const next = { ...finCategoryLabels, [cat]: trimmed || cat }
                  setFinCategoryLabels(next)
                  setEditingFinCatLabel(null)
                  await supabase.from('user_prefs').upsert({ key: 'finCategoryLabels', value: next, updated_at: new Date().toISOString() })
                }}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur() }}
                className="flex-1 text-xs font-semibold text-[#3d2c2c] uppercase tracking-wider bg-[#fdf0ec] border border-[#e8917a] rounded px-1.5 py-0.5 outline-none min-w-0 mr-1"
              />
            ) : (
              <span
                onDoubleClick={() => { setEditingFinCatLabel(cat); setFinCatLabelDraft(finCategoryLabels[cat] || cat) }}
                title="Double-tap to rename"
                className="text-xs font-semibold text-[#3d2c2c] uppercase tracking-wider cursor-pointer select-none flex-1 truncate mr-1"
              >{finCategoryLabels[cat] || cat}</span>
            )}
            <button
              onClick={() => { setAddingFinancialCard(isAdding ? null : cat); setNewFinCardTitle(''); setNewFinCardNotes('') }}
              className="w-6 h-6 rounded-full bg-[#fdf0ec] hover:bg-[#f0d9d0] text-[#e8917a] flex items-center justify-center text-sm font-medium transition-colors border border-[#f0d9d0] shrink-0">+</button>
          </div>

          {/* Add card form */}
          {isAdding && (
            <div className="mb-2 bg-white rounded-xl p-2.5 border border-[#f0d9d0] space-y-2">
              <input value={newFinCardTitle} onChange={e => setNewFinCardTitle(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') addFinCard(cat); if (e.key === 'Escape') setAddingFinancialCard(null) }}
                placeholder="Title" autoFocus
                className="w-full bg-[#fdf0ec] rounded-lg px-2.5 py-1.5 text-xs border border-[#f0d9d0] text-[#3d2c2c] placeholder-[#b8958a] outline-none focus:border-[#e8917a]" />
              <input value={newFinCardNotes} onChange={e => setNewFinCardNotes(e.target.value)}
                placeholder="Notes (optional)"
                className="w-full bg-[#fdf0ec] rounded-lg px-2.5 py-1.5 text-xs border border-[#f0d9d0] text-[#3d2c2c] placeholder-[#b8958a] outline-none focus:border-[#e8917a]" />
              <div className="flex gap-1.5">
                <button onClick={() => addFinCard(cat)} className="flex-1 bg-[#e8917a] text-white text-xs rounded-lg py-1.5 hover:bg-[#d4745d] transition-colors">Add</button>
                <button onClick={() => setAddingFinancialCard(null)} className="flex-1 bg-white text-[#7a5c5c] text-xs rounded-lg py-1.5 border border-[#f0d9d0]">Cancel</button>
              </div>
            </div>
          )}

          {/* Cards */}
          <div className="space-y-2 flex-1">
            {cards.length === 0 && !isAdding && (
              <div className="text-[10px] text-[#b8958a] italic py-1">Empty</div>
            )}
            {cards.map((card, ci) => {
              const ck = finCardKey(card.id)
              const thisItems = cardItems.filter(i => i.card_id === card.id && i.card_tab === 'financial').sort((a, b) => a.sort_order - b.sort_order)
              const isExpanded = ck in expandedCardItems ? expandedCardItems[ck] !== false : thisItems.length > 0
              return (
                <div key={card.id}
                  draggable
                  onDragStart={() => { setDraggingFinCardId(card.id); setDragOverFinCardId(null) }}
                  onDragEnd={() => { setDraggingFinCardId(null); setDragOverFinCardId(null) }}
                  onDragOver={e => { e.preventDefault(); e.stopPropagation(); setDragOverFinCardId(card.id) }}
                  onDragLeave={() => setDragOverFinCardId(null)}
                  onDrop={async e => {
                    e.preventDefault(); e.stopPropagation()
                    setDragOverFinCardId(null)
                    if (draggingFinCardId === null || draggingFinCardId === card.id) return
                    const dragCard = financialCards.find(c => c.id === draggingFinCardId)
                    if (!dragCard) return
                    const catCards = financialCards.filter(c => c.category === cat).sort((a, b) => a.sort_order - b.sort_order)
                    const withoutDrag = catCards.filter(c => c.id !== draggingFinCardId)
                    const targetIdx = withoutDrag.findIndex(c => c.id === card.id)
                    withoutDrag.splice(targetIdx, 0, { ...dragCard, category: cat })
                    const updates = withoutDrag.map((c, i) => ({ ...c, sort_order: i }))
                    setFinancialCards(prev => {
                      const others = prev.filter(c => c.category !== cat && c.id !== draggingFinCardId)
                      return [...others, ...updates]
                    })
                    await Promise.all(updates.map(c => supabase.from('financial_cards').update({ category: cat, sort_order: c.sort_order }).eq('id', c.id)))
                    setDraggingFinCardId(null)
                  }}
                  className={`bg-white rounded-xl px-2.5 py-2 border transition-all group cursor-grab active:cursor-grabbing ${
                    dragOverFinCardId === card.id ? 'border-[#e8917a] shadow-lg scale-[1.01]' : draggingFinCardId === card.id ? 'opacity-40 border-[#e8917a]' : 'border-[#f0d9d0] hover:border-[#e8917a]'
                  }`}>
                  <div className="flex items-start gap-1.5">
                    <div className="flex flex-col gap-0.5 pt-0.5 shrink-0">
                      <button onClick={() => moveFinCardUp(cards, ci)} disabled={ci === 0}
                        className="text-[9px] text-[#b8958a] hover:text-[#3d2c2c] disabled:opacity-20 leading-none">▲</button>
                      <button onClick={() => moveFinCardDown(cards, ci)} disabled={ci === cards.length - 1}
                        className="text-[9px] text-[#b8958a] hover:text-[#3d2c2c] disabled:opacity-20 leading-none">▼</button>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className={`text-xs font-medium cursor-pointer leading-snug ${card.completed ? 'line-through text-[#b8958a]' : 'text-[#3d2c2c]'}`}
                        onClick={() => setEditingFinancialCard(card)}>{card.title}</div>
                      {card.notes && <div className="text-[10px] text-[#7a5c5c] mt-0.5 leading-snug">{card.notes}</div>}
                      {/* Checklist toggle */}
                      <button onClick={() => setExpandedCardItems(prev => ({ ...prev, [ck]: !isExpanded }))}
                        className="text-[9px] text-[#b8958a] hover:text-[#e8917a] mt-1 transition-colors">
                        {isExpanded
                          ? `▴ checklist${thisItems.length > 0 ? ` (${thisItems.filter(i => i.completed).length}/${thisItems.length})` : ''}`
                          : '▾ checklist'}
                      </button>
                      {isExpanded && (
                        <div className="mt-1.5 space-y-1">
                          {thisItems.map(item => (
                            <div key={item.id}
                            draggable={editingItemId !== item.id}
                            onDragStart={e => { e.stopPropagation(); setDraggingItemId(item.id); setDragOverItemId(null) }}
                            onDragEnd={e => { e.stopPropagation(); setDraggingItemId(null); setDragOverItemId(null) }}
                            onDragOver={e => { if (!draggingItemId) return; e.preventDefault(); e.stopPropagation(); setDragOverItemId(item.id) }}
                            onDragLeave={() => setDragOverItemId(null)}
                            onDrop={async e => {
                              if (!draggingItemId) return
                              e.preventDefault(); e.stopPropagation()
                              setDragOverItemId(null)
                              await reorderCardItemsByDrag(thisItems, item.id)
                              setDraggingItemId(null)
                            }}
                            className={`flex items-center gap-1.5 rounded transition-all ${dragOverItemId === item.id && draggingItemId !== item.id ? 'bg-[#fdf0ec] ring-1 ring-[#e8917a]' : ''} ${draggingItemId === item.id ? 'opacity-40' : ''}`}>
                            <span className="text-[10px] text-[#d4b8b0] cursor-grab active:cursor-grabbing select-none leading-none shrink-0" title="Drag to reorder">⋮⋮</span>
                              <button onClick={() => toggleCardItem(item)}
                                className={`w-3.5 h-3.5 rounded-sm border flex items-center justify-center shrink-0 transition-colors ${item.completed ? 'bg-[#4caf7d] border-[#4caf7d]' : 'border-[#d8c4bc] hover:border-[#e8917a]'}`}>
                                {item.completed && <span className="text-white text-[8px]">✓</span>}
                              </button>
                              {editingItemId === item.id ? (
                                <input defaultValue={item.label} autoFocus onBlur={e => saveCardItemLabel(item.id, e.target.value)}
                                  onKeyDown={e => { if (e.key === 'Enter') saveCardItemLabel(item.id, e.currentTarget.value); if (e.key === 'Escape') setEditingItemId(null) }}
                                  className="flex-1 text-[10px] text-[#3d2c2c] bg-[#fdf0ec] rounded px-1 py-0.5 outline-none border border-[#e8917a]" />
                              ) : (
                                <span onClick={() => setEditingItemId(item.id)}
                                  className={`text-[10px] flex-1 cursor-pointer ${item.completed ? 'line-through text-[#b8958a]' : 'text-[#3d2c2c]'}`}>{item.label}</span>
                              )}
                              <button onClick={() => deleteCardItem(item.id)} className="text-[#f0d9d0] hover:text-red-400 text-[9px] transition-colors shrink-0">×</button>
                            </div>
                          ))}
                          {addingItemForCard === ck ? (
                            <div className="flex gap-1">
                              <input value={newItemLabel} onChange={e => setNewItemLabel(e.target.value)}
                                onKeyDown={e => { if (e.key === 'Enter') addCardItem(card.id, 'financial'); if (e.key === 'Escape') setAddingItemForCard(null) }}
                                placeholder="Add item..." autoFocus
                                className="flex-1 text-[10px] bg-[#fdf0ec] rounded px-2 py-1 outline-none border border-[#e8917a] text-[#3d2c2c] placeholder-[#b8958a]" />
                              <button onClick={() => addCardItem(card.id, 'financial')} className="text-[9px] bg-[#e8917a] text-white px-2 py-1 rounded">Add</button>
                            </div>
                          ) : (
                            <button onClick={() => { setAddingItemForCard(ck); setNewItemLabel('') }}
                              className="text-[9px] text-[#b8958a] hover:text-[#e8917a] transition-colors">+ add item</button>
                          )}
                        </div>
                      )}
                    </div>
                    <button onClick={() => setEditingFinancialCard(card)}
                      className="text-[#f0d9d0] group-hover:text-[#e8917a] text-xs transition-colors shrink-0 pt-0.5">✎</button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )
    }

    return (
      <div className="space-y-4">
        {/* Edit card modal */}
        {editingFinancialCard && (
          <div className="fixed inset-0 bg-black/50 flex items-end md:items-center justify-center z-50 p-4" onClick={() => setEditingFinancialCard(null)}>
            <div className="bg-[#fffdf9] rounded-2xl p-5 w-full max-w-lg space-y-3 shadow-xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
              <h3 className="text-base font-semibold text-[#3d2c2c]">Edit Card</h3>
              <input value={editingFinancialCard.title} onChange={e => setEditingFinancialCard({ ...editingFinancialCard, title: e.target.value })}
                className="w-full bg-[#fdf0ec] rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] outline-none focus:border-[#e8917a]" placeholder="Title" />
              <textarea value={editingFinancialCard.notes || ''} onChange={e => setEditingFinancialCard({ ...editingFinancialCard, notes: e.target.value })}
                className="w-full bg-[#fdf0ec] rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] outline-none focus:border-[#e8917a] resize-none" rows={4}
                placeholder="Notes..." />
              <div className="flex items-center gap-2">
                <input type="checkbox" id="fin-done" checked={editingFinancialCard.completed} onChange={e => setEditingFinancialCard({ ...editingFinancialCard, completed: e.target.checked })}
                  className="w-4 h-4 accent-[#4caf7d]" />
                <label htmlFor="fin-done" className="text-sm text-[#3d2c2c]">Mark complete</label>
              </div>
              <div>
                <div className="text-xs text-[#b8958a] mb-1">Move to category</div>
                <div className="flex flex-wrap gap-2">
                  {FIN_CATEGORIES.map(cat => (
                    <button key={cat} onClick={() => setEditingFinancialCard({ ...editingFinancialCard, category: cat })}
                      className={`text-xs px-3 py-1.5 rounded-full border transition-all ${editingFinancialCard.category === cat ? 'bg-[#e8917a] text-white border-[#e8917a]' : 'bg-white border-[#f0d9d0] text-[#3d2c2c] hover:bg-[#fdf0ec]'}`}>
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => saveFinCard(editingFinancialCard)} className="flex-1 bg-[#e8917a] text-white text-sm rounded-xl py-2 hover:bg-[#d4745d] transition-colors">Save</button>
                <button onClick={() => { if (window.confirm('Delete this card?')) deleteFinCard(editingFinancialCard.id) }} className="text-xs bg-white text-red-400 border border-red-200 rounded-xl px-3 py-2">Delete</button>
                <button onClick={() => setEditingFinancialCard(null)} className="text-xs text-[#b8958a] px-2">Cancel</button>
              </div>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0] flex items-center justify-between">
          <div>
            <div className="text-xs uppercase tracking-[0.28em] text-[#b8958a] mb-1">Financial</div>
            <h2 className="text-xl font-semibold text-[#3d2c2c]">Forever Financial Freedom</h2>
          </div>
          <button onClick={() => setFinancialLocked(true)} className="text-xs text-[#b8958a] hover:text-[#3d2c2c] border border-[#f0d9d0] rounded-xl px-3 py-1.5 transition-colors">🔒 Lock</button>
        </div>

        {/* 6×2 grid — desktop. Category pills — mobile */}
        {/* Row 1 */}
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          {ROW1.map(cat => renderCategoryColumn(cat))}
        </div>
        {/* Row 2 */}
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          {ROW2.map(cat => renderCategoryColumn(cat))}
        </div>

        {/* ── Row 3: Bills 1, Bills 2, Extra Money ────────────────────────── */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {['Bills 1', 'Bills 2', 'Extra Money'].map(cat => renderCategoryColumn(cat))}
        </div>

        {/* ── Reminder Banner ─────────────────────────────────────────────── */}
        <div className="bg-[#3d2c2c] rounded-2xl px-5 py-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          {['Pay credit cards in full', 'Fund LIFE for the next two weeks', 'Fund YEARLY LIFE', 'Fund FREEDOM', 'Invest'].map((item, i, arr) => (
            <React.Fragment key={item}>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#f0d9d0] whitespace-nowrap">{item}</span>
              {i < arr.length - 1 && <span className="text-[#e8917a] text-xs font-bold">|</span>}
            </React.Fragment>
          ))}
        </div>

        {/* ── Row 4: Yearly, Sports, Dad Payback ─────────────────────────── */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {['Yearly', 'Sports', 'Dad Payback'].map(cat => renderCategoryColumn(cat))}
        </div>

        {/* ── Freedom Tracker ──────────────────────────────────────────────── */}
        {(() => {
          const GOAL = 100000
          const STEP = 5000
          const STEPS = GOAL / STEP // 20 steps
          const pct = Math.round((freedomValue / GOAL) * 100)
          const fmt = (v: number) => v >= 1000 ? `$${(v / 1000).toFixed(0)}K` : `$${v}`

          const handleTrackerClick = (e: React.MouseEvent<HTMLDivElement>) => {
            const rect = e.currentTarget.getBoundingClientRect()
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
            const snapped = Math.round(ratio * STEPS) * STEP
            setFreedomValue(snapped)
            supabase.from('user_prefs').upsert({ key: 'freedom_tracker_value', value: snapped, updated_at: new Date().toISOString() }).then(() => {})
          }

          const handleTrackerDrag = (e: React.MouseEvent<HTMLDivElement>) => {
            if (e.buttons !== 1) return
            const rect = e.currentTarget.getBoundingClientRect()
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
            const snapped = Math.round(ratio * STEPS) * STEP
            if (snapped !== freedomValue) {
              setFreedomValue(snapped)
              supabase.from('user_prefs').upsert({ key: 'freedom_tracker_value', value: snapped, updated_at: new Date().toISOString() }).then(() => {})
            }
          }

          return (
            <div className="bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0] space-y-4">
              {/* Header */}
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs uppercase tracking-[0.28em] text-[#b8958a]">Freedom Fund</div>
                  <div className="text-lg font-semibold text-[#3d2c2c]">{fmt(freedomValue)}</div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-[#b8958a]">Goal</div>
                  <div className="text-lg font-semibold text-[#e8917a]">$100K</div>
                </div>
              </div>

              {/* Progress bar + drag track */}
              <div className="space-y-1">
                <div
                  ref={freedomDragRef}
                  className="relative h-8 cursor-pointer select-none"
                  onClick={handleTrackerClick}
                  onMouseMove={handleTrackerDrag}
                >
                  {/* Track */}
                  <div className="absolute top-1/2 -translate-y-1/2 w-full h-3 bg-[#f0d9d0] rounded-full overflow-hidden">
                    {/* Fill */}
                    <div className="h-full bg-[#4caf7d] rounded-full transition-all duration-150"
                      style={{ width: `${pct}%` }} />
                  </div>
                  {/* Tick marks */}
                  {Array.from({ length: STEPS + 1 }, (_, i) => (
                    <div key={i} className="absolute top-1/2 -translate-y-1/2 w-0.5 h-4 bg-[#fffdf9] rounded-full"
                      style={{ left: `${(i / STEPS) * 100}%`, transform: 'translateX(-50%) translateY(-50%)' }} />
                  ))}
                  {/* Handle */}
                  <div
                    className="absolute top-1/2 -translate-y-1/2 w-6 h-6 bg-white border-2 border-[#4caf7d] rounded-full shadow-md transition-all duration-150 flex items-center justify-center"
                    style={{ left: `${pct}%`, transform: 'translateX(-50%) translateY(-50%)' }}
                  >
                    <div className="w-2 h-2 bg-[#4caf7d] rounded-full" />
                  </div>
                </div>

                {/* Tick labels */}
                <div className="flex justify-between text-[9px] text-[#b8958a] px-0">
                  {[0, 25, 50, 75, 100].map(p => (
                    <span key={p}>${p}K</span>
                  ))}
                </div>
              </div>

              {/* Stats row */}
              <div className="flex items-center gap-4">
                <div className="flex-1 bg-[#fdf0ec] rounded-2xl px-4 py-2 text-center">
                  <div className="text-xs text-[#b8958a]">Progress</div>
                  <div className="text-lg font-bold text-[#4caf7d]">{pct}%</div>
                </div>
                <div className="flex-1 bg-[#fdf0ec] rounded-2xl px-4 py-2 text-center">
                  <div className="text-xs text-[#b8958a]">Remaining</div>
                  <div className="text-lg font-bold text-[#e8917a]">{fmt(GOAL - freedomValue)}</div>
                </div>
                <div className="flex-1 bg-[#fdf0ec] rounded-2xl px-4 py-2 text-center">
                  <div className="text-xs text-[#b8958a]">Step</div>
                  <div className="flex gap-2 justify-center mt-1">
                    <button onClick={() => {
                      const next = Math.max(0, freedomValue - STEP)
                      setFreedomValue(next)
                      supabase.from('user_prefs').upsert({ key: 'freedom_tracker_value', value: next, updated_at: new Date().toISOString() }).then(() => {})
                    }} className="w-6 h-6 bg-white border border-[#f0d9d0] rounded-full text-[#3d2c2c] text-xs hover:bg-[#f0d9d0] transition-colors">−</button>
                    <button onClick={() => {
                      const next = Math.min(GOAL, freedomValue + STEP)
                      setFreedomValue(next)
                      supabase.from('user_prefs').upsert({ key: 'freedom_tracker_value', value: next, updated_at: new Date().toISOString() }).then(() => {})
                    }} className="w-6 h-6 bg-white border border-[#f0d9d0] rounded-full text-[#3d2c2c] text-xs hover:bg-[#f0d9d0] transition-colors">+</button>
                  </div>
                </div>
              </div>

              {freedomValue === GOAL && (
                <div className="text-center text-sm font-semibold text-[#4caf7d] py-1">🎉 Freedom achieved — $100K reached!</div>
              )}
            </div>
          )
        })()}

        {renderAbundanceSection()}
      </div>
    )
  }

  // ─── ABUNDANCE ──────────────────────────────────────────────────────────────
  const abToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
  const abMoney = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
  const isPaycheckSource = (src: string) => /paycheck/i.test(src)

  const addAbundance = async () => {
    const amt = parseFloat(abAmount.replace(/[$,]/g, ''))
    const est = parseFloat(abEst.replace(/[$,]/g, ''))
    if (abKind === 'cash' && (!isFinite(amt) || amt <= 0)) return
    if (abKind === 'item' && !abItem.trim()) return
    setAbSaving(true)
    const row = {
      received_on: abDate || abToday(),
      kind: abKind,
      amount: abKind === 'cash' ? amt : null,
      item_name: abKind === 'item' ? abItem.trim() : null,
      est_value: abKind === 'item' && isFinite(est) ? est : null,
      source: abSource,
      note: abNote.trim() || null,
    }
    const { data, error } = await supabase.from('abundance_log').insert(row).select().single()
    setAbSaving(false)
    if (error || !data) { alert('Could not save, please try again.'); return }
    setAbundance(prev => [...prev, data as AbundanceEntry])
    setAbAmount(''); setAbItem(''); setAbEst(''); setAbNote(''); setAbDate(abToday())
    setAbFlash(true); setTimeout(() => setAbFlash(false), 2000)
  }

  const updateAbundance = async (entry: AbundanceEntry) => {
    setAbundance(prev => prev.map(e => e.id === entry.id ? entry : e))
    await supabase.from('abundance_log').update({
      received_on: entry.received_on, amount: entry.amount, item_name: entry.item_name, est_value: entry.est_value,
      source: entry.source, note: entry.note, updated_at: new Date().toISOString()
    }).eq('id', entry.id)
  }

  const deleteAbundance = async (id: string) => {
    if (!window.confirm('Delete this entry?')) return
    setAbundance(prev => prev.filter(e => e.id !== id))
    await supabase.from('abundance_log').delete().eq('id', id)
  }

  const saveAbundanceSources = async (next: string[]) => {
    setAbundanceSources(next)
    await supabase.from('user_prefs').upsert({ key: 'abundanceSources', value: next, updated_at: new Date().toISOString() })
  }

  const renderAbundanceQuickAdd = (inFinancial: boolean) => {
    const monthKey = abToday().slice(0, 7)
    const monthCount = abundance.filter(e => e.received_on.slice(0, 7) === monthKey).length
    const inputCls = 'bg-white rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] placeholder-[#b8958a] outline-none focus:border-[#e8917a] min-w-0'
    return (
      <div className="bg-[#fffdf9] rounded-3xl p-4 border border-[#f0d9d0]">
        <div className="flex items-center justify-between mb-3 gap-2">
          <div>
            <div className="text-sm font-semibold text-[#3d2c2c]">{inFinancial ? 'Add an entry' : 'Abundance'}</div>
            <div className="text-xs text-[#b8958a]">Log anything that comes in, money or gifts</div>
          </div>
          <div className="text-xs text-[#7a5c5c] text-right shrink-0">
            {abFlash ? <span className="text-[#4caf7d] font-semibold">Logged ✓</span> : <span>{monthCount} logged this month</span>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-[#fdf0ec] rounded-xl p-0.5 border border-[#f0d9d0] shrink-0">
            {(['cash', 'item'] as const).map(k => (
              <button key={k} onClick={() => setAbKind(k)}
                className={`text-xs px-3 py-1.5 rounded-lg transition-colors ${abKind === k ? 'bg-[#e8917a] text-white' : 'text-[#7a5c5c]'}`}>
                {k === 'cash' ? 'Cash' : 'Item'}
              </button>
            ))}
          </div>
          {abKind === 'cash' ? (
            <input value={abAmount} onChange={e => setAbAmount(e.target.value)} inputMode="decimal" placeholder="Amount"
              onKeyDown={e => { if (e.key === 'Enter') addAbundance() }}
              className={`${inputCls} w-28`} />
          ) : (
            <>
              <input value={abItem} onChange={e => setAbItem(e.target.value)} placeholder="What was it? (free show tickets)"
                onKeyDown={e => { if (e.key === 'Enter') addAbundance() }}
                className={`${inputCls} flex-1 min-w-[180px]`} />
              <input value={abEst} onChange={e => setAbEst(e.target.value)} inputMode="decimal" placeholder="Est. value (optional)"
                className={`${inputCls} w-36`} />
            </>
          )}
          <select value={abSource} onChange={e => setAbSource(e.target.value)} className={`${inputCls} w-auto`}>
            {abundanceSources.map(src => <option key={src} value={src}>{src}</option>)}
          </select>
          <input type="date" value={abDate} onChange={e => setAbDate(e.target.value)} className={`${inputCls} w-auto`} />
          <input value={abNote} onChange={e => setAbNote(e.target.value)} placeholder="Note (optional)"
            onKeyDown={e => { if (e.key === 'Enter') addAbundance() }}
            className={`${inputCls} flex-1 min-w-[120px]`} />
          <button onClick={addAbundance} disabled={abSaving}
            className="bg-[#e8917a] hover:bg-[#d4745d] disabled:opacity-50 text-white text-sm rounded-xl px-4 py-2 transition-colors shrink-0">
            {abSaving ? 'Saving...' : 'Add'}
          </button>
        </div>
      </div>
    )
  }

  const renderAbundanceSection = () => {
    const today = abToday()
    const inRange = (d: string) => abRange === 'all' ? true : abRange === 'year' ? d.slice(0, 4) === today.slice(0, 4) : d.slice(0, 7) === today.slice(0, 7)
    const cash = abundance
      .filter(e => e.kind === 'cash' && inRange(e.received_on) && (abIncludePaychecks || !isPaycheckSource(e.source)))
      .sort((a, b) => a.received_on.localeCompare(b.received_on) || a.created_at.localeCompare(b.created_at))
    const items = abundance.filter(e => e.kind === 'item' && inRange(e.received_on))
      .sort((a, b) => b.received_on.localeCompare(a.received_on))
    const total = cash.reduce((s, e) => s + Number(e.amount || 0), 0)
    const itemEst = items.reduce((s, e) => s + Number(e.est_value || 0), 0)

    // cumulative series by day
    const byDay: Record<string, number> = {}
    cash.forEach(e => { byDay[e.received_on] = (byDay[e.received_on] || 0) + Number(e.amount || 0) })
    const days = Object.keys(byDay).sort()
    const startStr = abRange === 'month' ? today.slice(0, 7) + '-01' : abRange === 'year' ? today.slice(0, 4) + '-01-01' : (days[0] || today)
    const toT = (d: string) => new Date(d + 'T12:00:00').getTime()
    const t0 = toT(startStr), t1 = Math.max(toT(today), days.length ? toT(days[days.length - 1]) : 0, t0 + 86400000)
    let run = 0
    const pts: { t: number; v: number }[] = [{ t: t0, v: 0 }]
    days.forEach(d => { run += byDay[d]; pts.push({ t: toT(d), v: run }) })
    pts.push({ t: t1, v: run })
    const W = 600, H = 170, P = 8
    const maxV = Math.max(run, 1)
    const xs = (t: number) => P + ((t - t0) / (t1 - t0)) * (W - 2 * P)
    const ys = (v: number) => H - P - (v / maxV) * (H - 2 * P)
    let path = `M ${xs(pts[0].t)} ${ys(0)}`
    for (let i = 1; i < pts.length; i++) { path += ` L ${xs(pts[i].t)} ${ys(pts[i - 1].v)} L ${xs(pts[i].t)} ${ys(pts[i].v)}` }
    const area = `${path} L ${xs(t1)} ${H - P} L ${xs(t0)} ${H - P} Z`
    const fmtDate = (t: number) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: abRange === 'all' ? '2-digit' : undefined })

    const bySource: Record<string, number> = {}
    cash.forEach(e => { bySource[e.source] = (bySource[e.source] || 0) + Number(e.amount || 0) })
    const sourceRows = Object.entries(bySource).sort((a, b) => b[1] - a[1])
    const maxSrc = Math.max(1, ...sourceRows.map(r => r[1]))
    const cashList = [...cash].reverse()
    const cellIn = 'bg-white rounded-lg px-2 py-1 text-xs border border-[#f0d9d0] text-[#3d2c2c] outline-none focus:border-[#e8917a] min-w-0'

    return (
      <div className="bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs uppercase tracking-[0.28em] text-[#b8958a] mb-1">Abundance</div>
            <h3 className="text-lg font-semibold text-[#3d2c2c]">Everything that has come in</h3>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex bg-[#fdf0ec] rounded-xl p-0.5 border border-[#f0d9d0]">
              {(['month', 'year', 'all'] as const).map(r => (
                <button key={r} onClick={() => setAbRange(r)}
                  className={`text-xs px-3 py-1.5 rounded-lg transition-colors ${abRange === r ? 'bg-[#e8917a] text-white' : 'text-[#7a5c5c]'}`}>
                  {r === 'month' ? 'Month' : r === 'year' ? 'Year' : 'All'}
                </button>
              ))}
            </div>
            <button role="switch" aria-checked={abIncludePaychecks} onClick={() => {
              const next = !abIncludePaychecks
              setAbIncludePaychecks(next)
              supabase.from('user_prefs').upsert({ key: 'abundanceIncludePaychecks', value: next, updated_at: new Date().toISOString() }).then(() => {})
            }} className="flex items-center gap-1.5">
              <span className="text-xs text-[#7a5c5c]">Include paychecks</span>
              <span className={`relative w-8 h-5 rounded-full transition-colors ${abIncludePaychecks ? 'bg-[#4caf7d]' : 'bg-[#e6d3cc]'}`}>
                <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${abIncludePaychecks ? 'translate-x-3' : ''}`} />
              </span>
            </button>
          </div>
        </div>

        {renderAbundanceQuickAdd(true)}

        {/* Totals + chart */}
        <div>
          <div className="flex flex-wrap items-end gap-x-6 gap-y-1 mb-2">
            <div>
              <div className="text-xs text-[#b8958a]">Cash received {abRange === 'month' ? 'this month' : abRange === 'year' ? 'this year' : 'all time'}</div>
              <div className="text-3xl font-semibold text-[#4caf7d]">{abMoney(total)}</div>
            </div>
            <div className="text-xs text-[#7a5c5c] pb-1">{cash.length} cash {cash.length === 1 ? 'entry' : 'entries'} · {items.length} {items.length === 1 ? 'item' : 'items'}{itemEst > 0 ? ` (est. ${abMoney(itemEst)})` : ''}</div>
          </div>
          {cash.length === 0 ? (
            <div className="text-sm text-[#b8958a] italic py-6 text-center bg-white rounded-2xl border border-[#f0d9d0]">Nothing logged yet for this view. Add your first one above.</div>
          ) : (
            <div className="bg-white rounded-2xl border border-[#f0d9d0] p-2">
              <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-40" preserveAspectRatio="none" role="img" aria-label="Cash received over time">
                <path d={area} fill="#4caf7d" opacity="0.15" />
                <path d={path} fill="none" stroke="#4caf7d" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
              </svg>
              <div className="flex justify-between text-[10px] text-[#b8958a] px-1">
                <span>{fmtDate(t0)}</span><span>Top: {abMoney(run)}</span><span>{fmtDate(t1)}</span>
              </div>
            </div>
          )}
        </div>

        {/* By source */}
        {sourceRows.length > 0 && (
          <div>
            <div className="text-xs uppercase tracking-widest text-[#b8958a] mb-2">By source</div>
            <div className="space-y-1.5">
              {sourceRows.map(([src, v]) => (
                <div key={src} className="flex items-center gap-2">
                  <span className="text-xs text-[#3d2c2c] w-36 truncate shrink-0">{src}</span>
                  <div className="flex-1 bg-[#fdf0ec] rounded-full h-2.5 overflow-hidden">
                    <div className="h-full bg-[#e8917a] rounded-full" style={{ width: `${(v / maxSrc) * 100}%` }} />
                  </div>
                  <span className="text-xs text-[#3d2c2c] w-20 text-right shrink-0">{abMoney(v)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Cash list */}
          <div>
            <div className="text-xs uppercase tracking-widest text-[#b8958a] mb-2">Cash</div>
            <div className="space-y-1.5 max-h-80 overflow-y-auto">
              {cashList.length === 0 && <div className="text-xs text-[#b8958a] italic">None yet</div>}
              {cashList.map(e => editingAbId === e.id && abEditDraft ? (
                <div key={e.id} className="bg-white rounded-xl border border-[#e8917a] p-2 space-y-1.5">
                  <div className="flex gap-1.5">
                    <input value={abEditDraft.amount ?? ''} inputMode="decimal" onChange={ev => setAbEditDraft({ ...abEditDraft, amount: ev.target.value === '' ? null : Number(ev.target.value.replace(/[$,]/g, '')) })} className={`${cellIn} w-24`} />
                    <select value={abEditDraft.source} onChange={ev => setAbEditDraft({ ...abEditDraft, source: ev.target.value })} className={`${cellIn} flex-1`}>
                      {Array.from(new Set([...abundanceSources, abEditDraft.source])).map(src => <option key={src} value={src}>{src}</option>)}
                    </select>
                    <input type="date" value={abEditDraft.received_on} onChange={ev => setAbEditDraft({ ...abEditDraft, received_on: ev.target.value })} className={cellIn} />
                  </div>
                  <input value={abEditDraft.note ?? ''} placeholder="Note" onChange={ev => setAbEditDraft({ ...abEditDraft, note: ev.target.value || null })} className={`${cellIn} w-full`} />
                  <div className="flex gap-1.5">
                    <button onClick={async () => { if (abEditDraft.amount && abEditDraft.amount > 0) { await updateAbundance(abEditDraft); setEditingAbId(null) } }} className="text-xs bg-[#e8917a] text-white rounded-lg px-3 py-1">Save</button>
                    <button onClick={() => setEditingAbId(null)} className="text-xs text-[#b8958a] px-2">Cancel</button>
                  </div>
                </div>
              ) : (
                <div key={e.id} className="flex items-center gap-2 bg-white rounded-xl border border-[#f0d9d0] px-3 py-2 group">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-[#3d2c2c]"><span className="font-semibold text-[#4caf7d]">{abMoney(Number(e.amount || 0))}</span> <span className="text-xs text-[#7a5c5c]">{e.source}</span></div>
                    <div className="text-[10px] text-[#b8958a] truncate">{new Date(e.received_on + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}{e.note ? ` · ${e.note}` : ''}</div>
                  </div>
                  <button onClick={() => { setEditingAbId(e.id); setAbEditDraft(e) }} className="text-[#d4b8b0] hover:text-[#e8917a] text-xs" title="Edit">✎</button>
                  <button onClick={() => deleteAbundance(e.id)} className="text-[#d4b8b0] hover:text-red-400 text-sm" title="Delete">×</button>
                </div>
              ))}
            </div>
          </div>

          {/* Non-cash items */}
          <div>
            <div className="text-xs uppercase tracking-widest text-[#b8958a] mb-2">Non-cash items</div>
            <div className="space-y-1.5 max-h-80 overflow-y-auto">
              {items.length === 0 && <div className="text-xs text-[#b8958a] italic">None yet</div>}
              {items.map(e => (
                <div key={e.id} className="flex items-center gap-2 bg-white rounded-xl border border-[#f0d9d0] px-3 py-2">
                  <div className="flex-1 min-w-0">
                    <input defaultValue={e.item_name ?? ''} key={`n-${e.id}-${e.item_name}`}
                      onBlur={ev => { const v = ev.target.value.trim(); if (v && v !== e.item_name) updateAbundance({ ...e, item_name: v }) }}
                      onKeyDown={ev => { if (ev.key === 'Enter') ev.currentTarget.blur() }}
                      className="w-full text-sm text-[#3d2c2c] bg-transparent outline-none focus:bg-[#fdf0ec] rounded px-1 -mx-1" />
                    <div className="text-[10px] text-[#b8958a] truncate">{e.source} · {new Date(e.received_on + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}{e.note ? ` · ${e.note}` : ''}</div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <span className="text-xs text-[#b8958a]">est. $</span>
                    <input defaultValue={e.est_value ?? ''} key={`v-${e.id}-${e.est_value}`} inputMode="decimal" placeholder="0"
                      onBlur={ev => {
                        const raw = ev.target.value.replace(/[$,]/g, '').trim()
                        const v = raw === '' ? null : Number(raw)
                        if (v !== null && !isFinite(v)) return
                        if (v !== (e.est_value === null ? null : Number(e.est_value))) updateAbundance({ ...e, est_value: v })
                      }}
                      onKeyDown={ev => { if (ev.key === 'Enter') ev.currentTarget.blur() }}
                      className="w-16 text-xs text-[#3d2c2c] bg-[#fdf0ec] border border-[#f0d9d0] rounded px-1.5 py-0.5 outline-none focus:border-[#e8917a]" />
                  </div>
                  <button onClick={() => deleteAbundance(e.id)} className="text-[#d4b8b0] hover:text-red-400 text-sm" title="Delete">×</button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ─── LIBRARY VIEW ────────────────────────────────────────────────────────────
  const renderLibraryView = () => {
    const ROW1_CATS = ['Life', 'Boys', 'SteeleBroz']
    const ROW2_CATS = ['Medical', 'Star']
    const ALL_LIB_CATS = [...ROW1_CATS, ...ROW2_CATS]
    const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || ''

    const saveLibraryCard = async (card: LibraryCard) => {
      setLibraryCards(prev => prev.map(c => c.id === card.id ? card : c))
      await supabase.from('library_cards').update({ title: card.title, body: card.body, category: card.category, updated_at: new Date().toISOString() }).eq('id', card.id)
      setEditingLibraryCard(null)
    }

    const deleteLibraryCard = async (id: string) => {
      const files = libraryFiles.filter(f => f.card_id === id)
      for (const f of files) {
        await supabase.storage.from('library-files').remove([f.storage_path])
      }
      setLibraryFiles(prev => prev.filter(f => f.card_id !== id))
      setLibraryCards(prev => prev.filter(c => c.id !== id))
      await supabase.from('library_cards').delete().eq('id', id)
    }

    const uploadFile = async (cardId: string, file: File) => {
      setUploadingForCard(cardId)
      setLibraryUploadError(null)
      try {
        const ext = file.name.split('.').pop()
        const path = `${cardId}/${Date.now()}.${ext}`
        const { error } = await supabase.storage.from('library-files').upload(path, file)
        if (error) throw error
        const existing = libraryFiles.filter(f => f.card_id === cardId)
        const { data } = await supabase.from('library_files').insert({
          card_id: cardId, file_name: file.name, file_type: file.type, storage_path: path, sort_order: existing.length
        }).select().single()
        if (data) setLibraryFiles(prev => [...prev, data])
      } catch (e) {
        setLibraryUploadError('Upload failed — please try again.')
        console.warn('Upload error:', e)
      } finally {
        setUploadingForCard(null)
      }
    }

    const deleteFile = async (file: LibraryFile) => {
      await supabase.storage.from('library-files').remove([file.storage_path])
      setLibraryFiles(prev => prev.filter(f => f.id !== file.id))
      await supabase.from('library_files').delete().eq('id', file.id)
      if (viewingLibraryFile?.id === file.id) setViewingLibraryFile(null)
    }

    const getFileUrl = (path: string) =>
      `${SUPABASE_URL}/storage/v1/object/public/library-files/${path}`

    const formatBody = (text: string) =>
      text.split('\n').map(line => {
        const isBullet = line.trim().startsWith('- ') || line.trim().startsWith('* ')
        const html = line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        return isBullet
          ? `<li class="ml-4 list-disc">${html.replace(/^[\-\*]\s/, '')}</li>`
          : `<p class="${html.trim() ? '' : 'h-2'}">${html}</p>`
      }).join('')

    const moveLibCardUp = async (cards: LibraryCard[], ci: number) => {
      if (ci === 0) return
      const a = cards[ci - 1], b = cards[ci]
      const updates = [{...a, sort_order: b.sort_order}, {...b, sort_order: a.sort_order}]
      setLibraryCards(prev => prev.map(c => updates.find(u => u.id === c.id) || c))
      await Promise.all(updates.map(u => supabase.from('library_cards').update({ sort_order: u.sort_order }).eq('id', u.id)))
    }

    const moveLibCardDown = async (cards: LibraryCard[], ci: number) => {
      if (ci === cards.length - 1) return
      const a = cards[ci], b = cards[ci + 1]
      const updates = [{...a, sort_order: b.sort_order}, {...b, sort_order: a.sort_order}]
      setLibraryCards(prev => prev.map(c => updates.find(u => u.id === c.id) || c))
      await Promise.all(updates.map(u => supabase.from('library_cards').update({ sort_order: u.sort_order }).eq('id', u.id)))
    }

    const renderLibCol = (cat: string) => {
      const cards = libraryCards.filter(c => c.category === cat).sort((a, b) => a.sort_order - b.sort_order)
      const isAdding = addingLibraryCard === cat

      return (
        <div key={cat} className="bg-[#fffdf9] rounded-2xl p-3 border border-[#f0d9d0] flex flex-col min-w-0">
          {/* Header */}
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[#3d2c2c] uppercase tracking-wider">{cat}</span>
            <button onClick={() => { setAddingLibraryCard(isAdding ? null : cat); setNewLibCardTitle(''); setNewLibCardBody('') }}
              className="w-6 h-6 rounded-full bg-[#fdf0ec] hover:bg-[#f0d9d0] text-[#e8917a] flex items-center justify-center text-sm font-medium transition-colors border border-[#f0d9d0]">+</button>
          </div>

          {/* Add form */}
          {isAdding && (
            <div className="mb-2 bg-white rounded-xl p-2.5 border border-[#f0d9d0] space-y-2">
              <input value={newLibCardTitle} onChange={e => setNewLibCardTitle(e.target.value)}
                onKeyDown={e => { if (e.key === 'Escape') setAddingLibraryCard(null) }}
                placeholder="Title" autoFocus
                className="w-full bg-[#fdf0ec] rounded-lg px-2.5 py-1.5 text-xs border border-[#f0d9d0] text-[#3d2c2c] placeholder-[#b8958a] outline-none focus:border-[#e8917a]" />
              <textarea value={newLibCardBody} onChange={e => setNewLibCardBody(e.target.value)}
                placeholder="Notes... **bold**, - bullets" rows={3}
                className="w-full bg-[#fdf0ec] rounded-lg px-2.5 py-1.5 text-xs border border-[#f0d9d0] text-[#3d2c2c] placeholder-[#b8958a] outline-none focus:border-[#e8917a] resize-none" />
              <div className="flex gap-1.5">
                <button onClick={async () => {
                  if (!newLibCardTitle.trim()) return
                  const existing = libraryCards.filter(c => c.category === cat)
                  const { data } = await supabase.from('library_cards').insert({
                    category: cat, title: newLibCardTitle.trim(), body: newLibCardBody.trim() || null, sort_order: existing.length
                  }).select().single()
                  if (data) setLibraryCards(prev => [...prev, data])
                  setNewLibCardTitle(''); setNewLibCardBody(''); setAddingLibraryCard(null)
                }} className="flex-1 bg-[#e8917a] text-white text-xs rounded-lg py-1.5 hover:bg-[#d4745d] transition-colors">Add</button>
                <button onClick={() => setAddingLibraryCard(null)} className="flex-1 bg-white text-[#7a5c5c] text-xs rounded-lg py-1.5 border border-[#f0d9d0]">Cancel</button>
              </div>
            </div>
          )}

          {/* Cards */}
          <div className="space-y-2 flex-1">
            {cards.length === 0 && !isAdding && (
              <div className="text-[10px] text-[#b8958a] italic py-1">Empty</div>
            )}
            {cards.map((card, ci) => {
              const files = libraryFiles.filter(f => f.card_id === card.id)
              const ck = `library-${card.id}`
              const thisItems = cardItems.filter(i => i.card_id === parseInt(card.id) && i.card_tab === 'financial').length  // library uses separate files
              void thisItems
              return (
                <div key={card.id} className="bg-white rounded-xl px-2.5 py-2.5 border border-[#f0d9d0] hover:border-[#e8917a] transition-all group">
                  <div className="flex items-start gap-1.5">
                    <div className="flex flex-col gap-0.5 pt-0.5 shrink-0">
                      <button onClick={() => moveLibCardUp(cards, ci)} disabled={ci === 0}
                        className="text-[9px] text-[#b8958a] hover:text-[#3d2c2c] disabled:opacity-20 leading-none">▲</button>
                      <button onClick={() => moveLibCardDown(cards, ci)} disabled={ci === cards.length - 1}
                        className="text-[9px] text-[#b8958a] hover:text-[#3d2c2c] disabled:opacity-20 leading-none">▼</button>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-medium text-[#3d2c2c] cursor-pointer leading-snug mb-1"
                        onClick={() => setEditingLibraryCard(card)}>{card.title}</div>
                      {card.body && (
                        <div className="text-[10px] text-[#7a5c5c] leading-relaxed mb-1.5"
                          dangerouslySetInnerHTML={{ __html: formatBody(card.body) }} />
                      )}
                      {/* Checklist */}
                      {(() => {
                        const items = libChecklist.filter(i => i.card_id === card.id).sort((a, b) => a.sort_order - b.sort_order)
                        return (
                          <div className="mt-1 mb-1">
                            {items.map(item => (
                              <div key={item.id}
                            draggable={editingLibItemId !== item.id}
                            onDragStart={e => { e.stopPropagation(); setDraggingItemId(item.id); setDragOverItemId(null) }}
                            onDragEnd={e => { e.stopPropagation(); setDraggingItemId(null); setDragOverItemId(null) }}
                            onDragOver={e => { if (!draggingItemId) return; e.preventDefault(); e.stopPropagation(); setDragOverItemId(item.id) }}
                            onDragLeave={() => setDragOverItemId(null)}
                            onDrop={async e => {
                              if (!draggingItemId) return
                              e.preventDefault(); e.stopPropagation()
                              setDragOverItemId(null)
                              await reorderLibItemsByDrag(items, item.id)
                              setDraggingItemId(null)
                            }}
                            className={`flex items-center gap-1.5 py-0.5 group/ci rounded transition-all ${dragOverItemId === item.id && draggingItemId !== item.id ? 'bg-[#fdf0ec] ring-1 ring-[#e8917a]' : ''} ${draggingItemId === item.id ? 'opacity-40' : ''}`}>
                            <span className="text-[10px] text-[#d4b8b0] cursor-grab active:cursor-grabbing select-none leading-none shrink-0" title="Drag to reorder">⋮⋮</span>
                                <button onClick={async () => {
                                  const updated = { ...item, completed: !item.completed }
                                  setLibChecklist(prev => prev.map(i => i.id === item.id ? updated : i))
                                  await supabase.from('library_checklist').update({ completed: updated.completed }).eq('id', item.id)
                                }} className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 transition-all ${
                                  item.completed ? 'bg-[#4caf7d] border-[#4caf7d]' : 'border-[#d4b8b0] bg-white'
                                }`}>
                                  {item.completed && <span className="text-white text-[8px] leading-none">✓</span>}
                                </button>
                                {editingLibItemId === item.id ? (
                                  <input autoFocus defaultValue={item.label}
                                    className="flex-1 text-[10px] bg-[#fdf0ec] rounded px-1.5 py-0.5 border border-[#f0d9d0] outline-none focus:border-[#e8917a] text-[#3d2c2c]"
                                    onBlur={async e => {
                                      const val = e.target.value.trim()
                                      if (val && val !== item.label) {
                                        const updated = { ...item, label: val }
                                        setLibChecklist(prev => prev.map(i => i.id === item.id ? updated : i))
                                        await supabase.from('library_checklist').update({ label: val }).eq('id', item.id)
                                      }
                                      setEditingLibItemId(null)
                                    }}
                                    onKeyDown={e => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur() }}
                                  />
                                ) : (
                                  <span onClick={() => setEditingLibItemId(item.id)}
                                    className={`flex-1 text-[10px] cursor-pointer leading-snug ${
                                      item.completed ? 'line-through text-[#b8958a]' : 'text-[#3d2c2c]'
                                    }`}>{item.label}</span>
                                )}
                                <button onClick={async () => {
                                  setLibChecklist(prev => prev.filter(i => i.id !== item.id))
                                  await supabase.from('library_checklist').delete().eq('id', item.id)
                                }} className="opacity-0 group-hover/ci:opacity-100 text-[#d4b8b0] hover:text-red-400 text-[10px] leading-none transition-opacity">×</button>
                              </div>
                            ))}
                            {addingLibItemForCard === card.id ? (
                              <div className="flex items-center gap-1 mt-1">
                                <input autoFocus value={newLibItemLabel} onChange={e => setNewLibItemLabel(e.target.value)}
                                  placeholder="Checklist item"
                                  className="flex-1 text-[10px] bg-[#fdf0ec] rounded px-1.5 py-0.5 border border-[#f0d9d0] outline-none focus:border-[#e8917a] text-[#3d2c2c] placeholder-[#b8958a]"
                                  onKeyDown={async e => {
                                    if (e.key === 'Enter' && newLibItemLabel.trim()) {
                                      const existing = libChecklist.filter(i => i.card_id === card.id)
                                      const { data } = await supabase.from('library_checklist').insert({
                                        card_id: card.id, label: newLibItemLabel.trim(), completed: false, sort_order: existing.length
                                      }).select().single()
                                      if (data) setLibChecklist(prev => [...prev, data])
                                      setNewLibItemLabel('')
                                    }
                                    if (e.key === 'Escape') { setAddingLibItemForCard(null); setNewLibItemLabel('') }
                                  }}
                                />
                                <button onClick={async () => {
                                  if (!newLibItemLabel.trim()) return
                                  const existing = libChecklist.filter(i => i.card_id === card.id)
                                  const { data } = await supabase.from('library_checklist').insert({
                                    card_id: card.id, label: newLibItemLabel.trim(), completed: false, sort_order: existing.length
                                  }).select().single()
                                  if (data) setLibChecklist(prev => [...prev, data])
                                  setNewLibItemLabel('')
                                }} className="text-[9px] bg-[#e8917a] text-white rounded px-1.5 py-0.5">Add</button>
                                <button onClick={() => { setAddingLibItemForCard(null); setNewLibItemLabel('') }}
                                  className="text-[9px] text-[#b8958a]">✕</button>
                              </div>
                            ) : (
                              <button onClick={() => { setAddingLibItemForCard(card.id); setNewLibItemLabel('') }}
                                className="text-[9px] text-[#b8958a] hover:text-[#e8917a] mt-0.5 transition-colors">+ checklist item</button>
                            )}
                          </div>
                        )
                      })()}
                      {/* Files */}
                      {files.length > 0 && (
                        <div className="space-y-1 mb-1">
                          {files.map(f => (
                            <button key={f.id} onClick={() => setViewingLibraryFile(f)}
                              className="flex items-center gap-1.5 w-full bg-[#fdf0ec] hover:bg-[#f0d9d0] rounded-lg px-2 py-1 transition-colors text-left">
                              <span className="text-xs">{f.file_type === 'application/pdf' || f.file_name.endsWith('.pdf') ? '📎' : f.file_type.startsWith('image/') ? '🖼️' : '📄'}</span>
                              <span className="text-[10px] text-[#3d2c2c] truncate flex-1">{f.file_name}</span>
                              <span className="text-[10px] text-[#e8917a]">Open</span>
                            </button>
                          ))}
                        </div>
                      )}
                      <label className="block cursor-pointer">
                        <span className="text-[9px] text-[#b8958a] hover:text-[#e8917a] transition-colors">+ attach file</span>
                        <input type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.gif,.webp" className="hidden" onChange={async e => {
                          const file = e.target.files?.[0]
                          if (file) { await uploadFile(card.id, file); e.target.value = '' }
                        }} />
                      </label>
                      {uploadingForCard === card.id && <div className="text-[9px] text-[#e8917a] mt-0.5">Uploading...</div>}
                    </div>
                    <button onClick={() => setEditingLibraryCard(card)}
                      className="text-[#f0d9d0] group-hover:text-[#e8917a] text-xs transition-colors shrink-0 pt-0.5">✎</button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )
    }

    return (
      <div className="space-y-4">
        {/* Inline file viewer */}
        {viewingLibraryFile && (
          <div className="fixed inset-0 bg-black/80 z-50 flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 bg-[#fffdf9] border-b border-[#f0d9d0]">
              <span className="text-sm font-medium text-[#3d2c2c] truncate max-w-[70vw]">{viewingLibraryFile.file_name}</span>
              <button onClick={() => setViewingLibraryFile(null)} className="text-[#b8958a] hover:text-[#3d2c2c] text-2xl px-2">×</button>
            </div>
            <div className="flex-1 overflow-hidden">
              {viewingLibraryFile.file_type === 'application/pdf' || viewingLibraryFile.file_name.endsWith('.pdf') ? (
                <iframe src={getFileUrl(viewingLibraryFile.storage_path)} className="w-full h-full border-0" title={viewingLibraryFile.file_name} />
              ) : viewingLibraryFile.file_type.startsWith('image/') ? (
                <div className="flex items-center justify-center h-full p-4">
                  <img src={getFileUrl(viewingLibraryFile.storage_path)} alt={viewingLibraryFile.file_name} className="max-w-full max-h-full object-contain rounded-xl" />
                </div>
              ) : (
                <div className="flex items-center justify-center h-full">
                  <div className="text-center">
                    <div className="text-4xl mb-3">📄</div>
                    <p className="text-[#fffdf9] mb-4 text-sm">{viewingLibraryFile.file_name}</p>
                    <a href={getFileUrl(viewingLibraryFile.storage_path)} download={viewingLibraryFile.file_name}
                      className="bg-[#e8917a] text-white px-4 py-2 rounded-xl text-sm">Download</a>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Edit card modal */}
        {editingLibraryCard && (
          <div className="fixed inset-0 bg-black/50 flex items-end md:items-center justify-center z-50 p-4" onClick={() => setEditingLibraryCard(null)}>
            <div className="bg-[#fffdf9] rounded-2xl p-5 w-full max-w-lg space-y-3 shadow-xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
              <h3 className="text-base font-semibold text-[#3d2c2c]">Edit Card</h3>
              <input value={editingLibraryCard.title} onChange={e => setEditingLibraryCard({ ...editingLibraryCard, title: e.target.value })}
                className="w-full bg-[#fdf0ec] rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] outline-none focus:border-[#e8917a]" placeholder="Title" />
              <textarea value={editingLibraryCard.body || ''} onChange={e => setEditingLibraryCard({ ...editingLibraryCard, body: e.target.value })}
                className="w-full bg-[#fdf0ec] rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] outline-none focus:border-[#e8917a] resize-none font-mono" rows={6}
                placeholder="Notes... Use **bold** for bold, - for bullets" />
              <div>
                <div className="text-xs text-[#b8958a] mb-1">Move to category</div>
                <div className="flex flex-wrap gap-2">
                  {ALL_LIB_CATS.map(cat => (
                    <button key={cat} onClick={() => setEditingLibraryCard({ ...editingLibraryCard, category: cat })}
                      className={`text-xs px-3 py-1.5 rounded-full border transition-all ${editingLibraryCard.category === cat ? 'bg-[#e8917a] text-white border-[#e8917a]' : 'bg-white border-[#f0d9d0] text-[#3d2c2c] hover:bg-[#fdf0ec]'}`}>
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
              {(() => {
                const files = libraryFiles.filter(f => f.card_id === editingLibraryCard.id)
                return files.length > 0 && (
                  <div>
                    <div className="text-xs text-[#b8958a] mb-1">Attached files</div>
                    <div className="space-y-1">
                      {files.map(f => (
                        <div key={f.id} className="flex items-center gap-2 bg-white rounded-xl px-3 py-2 border border-[#f0d9d0]">
                          <span className="text-sm flex-1 truncate text-[#3d2c2c]">{f.file_name}</span>
                          <button onClick={() => setViewingLibraryFile(f)} className="text-xs text-[#e8917a] hover:text-[#d4745d]">Open</button>
                          <button onClick={() => deleteFile(f)} className="text-xs text-red-400 hover:text-red-600">×</button>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })()}
              <div>
                <label className="block">
                  <span className="text-xs text-[#b8958a]">Attach file (PDF, image, doc)</span>
                  <input type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.gif,.webp" onChange={async e => {
                    const file = e.target.files?.[0]
                    if (file && editingLibraryCard) { await uploadFile(editingLibraryCard.id, file); e.target.value = '' }
                  }} className="block mt-1 text-xs text-[#3d2c2c] w-full" />
                </label>
                {uploadingForCard === editingLibraryCard.id && <div className="text-xs text-[#e8917a] mt-1">Uploading...</div>}
                {libraryUploadError && <div className="text-xs text-red-400 mt-1">{libraryUploadError}</div>}
              </div>
              <div className="flex gap-2">
                <button onClick={() => saveLibraryCard(editingLibraryCard)} className="flex-1 bg-[#e8917a] text-white text-sm rounded-xl py-2 hover:bg-[#d4745d] transition-colors">Save</button>
                <button onClick={() => { if (window.confirm('Delete this card and all its files?')) deleteLibraryCard(editingLibraryCard.id) }} className="text-xs bg-white text-red-400 border border-red-200 rounded-xl px-3 py-2">Delete</button>
                <button onClick={() => setEditingLibraryCard(null)} className="text-xs text-[#b8958a] px-2">Cancel</button>
              </div>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0]">
          <div className="text-xs uppercase tracking-[0.28em] text-[#b8958a] mb-1">Library</div>
          <h2 className="text-xl font-semibold text-[#3d2c2c]">Your Reference Library</h2>
          <p className="text-sm text-[#7a5c5c] mt-1">Tap any file to open it in the app. Use **bold** and - bullets in notes.</p>
        </div>

        {!libraryLoaded && (
          <div className="text-sm text-[#b8958a] italic text-center py-4">Loading library...</div>
        )}

        {/* Row 1: Life · Boys · SteeleBroz */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {ROW1_CATS.map(cat => renderLibCol(cat))}
        </div>

        {/* Row 2: Medical · Star */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {ROW2_CATS.map(cat => renderLibCol(cat))}
        </div>
      </div>
    )
  }

  const renderNutritionView = () => {
    const todayNY = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })

    const adjustHydration = async (field: 'bottles_count' | 'packets_count', delta: number) => {
      const current = hydrationLog ? hydrationLog[field] : 0
      const next = Math.max(0, current + delta)
      if (hydrationLog) {
        const updated = { ...hydrationLog, [field]: next }
        setHydrationLog(updated)
        await supabase.from('hydration_log').update({ [field]: next }).eq('log_date', todayNY)
      } else {
        const newRow = { log_date: todayNY, day_plan_id: activeDayPlanId, bottles_count: field === 'bottles_count' ? next : 0, packets_count: field === 'packets_count' ? next : 0 }
        const { data } = await supabase.from('hydration_log').insert(newRow).select().single()
        if (data) setHydrationLog(data)
      }
    }

    const activeDayTarget = activeDayPlanId ? dayTargets.find(t => t.day_plan_id === activeDayPlanId) : null

    const getCategories = (store: 'costco' | 'publix') => {
      const items = shoppingItems.filter(i => i.store === store)
      const seen = new Map<string, number>()
      items.forEach(i => { if (!seen.has(i.category)) seen.set(i.category, i.category_sort_order) })
      return Array.from(seen.entries()).sort((a, b) => a[1] - b[1]).map(([cat]) => cat)
    }

    const checkItem = async (item: ShoppingItem) => {
      setShoppingItems(prev => prev.map(i => i.id === item.id ? { ...i, checked: true } : i))
      await supabase.from('shopping_items').update({ checked: true }).eq('id', item.id)
    }

    const resetStore = async (store: 'costco' | 'publix') => {
      setShoppingItems(prev => prev.map(i => i.store === store ? { ...i, checked: false } : i))
      await supabase.from('shopping_items').update({ checked: false }).eq('store', store)
    }

    const addShoppingItem = async (store: 'costco' | 'publix', category: string, name: string) => {
      if (!name.trim()) return
      const existing = shoppingItems.filter(i => i.store === store && i.category === category)
      const catSortOrder = shoppingItems.find(i => i.store === store && i.category === category)?.category_sort_order ?? shoppingItems.filter(i => i.store === store).length
      const newItem = { store, category, category_sort_order: catSortOrder, name: name.trim(), sort_order: existing.length, checked: false }
      const { data } = await supabase.from('shopping_items').insert(newItem).select().single()
      if (data) setShoppingItems(prev => [...prev, data])
    }

    const addCategory = async (store: 'costco' | 'publix', categoryName: string) => {
      if (!categoryName.trim()) return
      const storeItems = shoppingItems.filter(i => i.store === store)
      const maxCatOrder = storeItems.length > 0 ? Math.max(...storeItems.map(i => i.category_sort_order)) + 1 : 0
      const newItem = { store, category: categoryName.trim(), category_sort_order: maxCatOrder, name: 'New item', sort_order: 0, checked: false }
      const { data } = await supabase.from('shopping_items').insert(newItem).select().single()
      if (data) setShoppingItems(prev => [...prev, data])
    }

    const deleteShoppingItem = async (id: string) => {
      setShoppingItems(prev => prev.filter(i => i.id !== id))
      await supabase.from('shopping_items').delete().eq('id', id)
    }

    const saveShoppingName = async (id: string, name: string) => {
      setShoppingItems(prev => prev.map(i => i.id === id ? { ...i, name } : i))
      await supabase.from('shopping_items').update({ name, updated_at: new Date().toISOString() }).eq('id', id)
      setEditingShoppingId(null)
    }

    const moveItemToStore = async (item: ShoppingItem, targetStore: 'costco' | 'publix') => {
      const targetItems = shoppingItems.filter(i => i.store === targetStore && i.category === item.category)
      const catOrder = targetItems[0]?.category_sort_order ?? shoppingItems.filter(i => i.store === targetStore).length
      const maxOrder = targetItems.length > 0 ? Math.max(...targetItems.map(i => i.sort_order)) + 1 : 0
      setShoppingItems(prev => prev.map(i => i.id === item.id ? { ...i, store: targetStore, sort_order: maxOrder, category_sort_order: catOrder } : i))
      await supabase.from('shopping_items').update({ store: targetStore, sort_order: maxOrder, category_sort_order: catOrder, updated_at: new Date().toISOString() }).eq('id', item.id)
    }

    const moveItemUp = async (items: ShoppingItem[], index: number) => {
      if (index === 0) return
      const a = items[index], b = items[index - 1]
      const ao = a.sort_order, bo = b.sort_order
      setShoppingItems(prev => prev.map(i => i.id === a.id ? { ...i, sort_order: bo } : i.id === b.id ? { ...i, sort_order: ao } : i))
      await Promise.all([supabase.from('shopping_items').update({ sort_order: bo }).eq('id', a.id), supabase.from('shopping_items').update({ sort_order: ao }).eq('id', b.id)])
    }

    const moveItemDown = async (items: ShoppingItem[], index: number) => { if (index < items.length - 1) await moveItemUp(items, index + 1) }

    const moveCategoryUp = async (store: 'costco' | 'publix', categories: string[], catIndex: number) => {
      if (catIndex === 0) return
      const catA = categories[catIndex], catB = categories[catIndex - 1]
      const itemsA = shoppingItems.filter(i => i.store === store && i.category === catA)
      const itemsB = shoppingItems.filter(i => i.store === store && i.category === catB)
      const orderA = itemsA[0]?.category_sort_order ?? catIndex
      const orderB = itemsB[0]?.category_sort_order ?? (catIndex - 1)
      setShoppingItems(prev => prev.map(i => {
        if (i.store === store && i.category === catA) return { ...i, category_sort_order: orderB }
        if (i.store === store && i.category === catB) return { ...i, category_sort_order: orderA }
        return i
      }))
      await Promise.all([...itemsA.map(i => supabase.from('shopping_items').update({ category_sort_order: orderB }).eq('id', i.id)), ...itemsB.map(i => supabase.from('shopping_items').update({ category_sort_order: orderA }).eq('id', i.id))])
    }

    const moveCategoryDown = async (store: 'costco' | 'publix', categories: string[], catIndex: number) => {
      if (catIndex < categories.length - 1) await moveCategoryUp(store, categories, catIndex + 1)
    }

    const addTimeBlock = async (dayPlanId: string) => {
      if (!newBlockTime.trim() || !newBlockTitle.trim()) return
      const existing = timeBlocks.filter(b => b.day_plan_id === dayPlanId)
      const { data } = await supabase.from('time_blocks').insert({ day_plan_id: dayPlanId, time: newBlockTime.trim(), title: newBlockTitle.trim(), note: newBlockNote.trim() || null, variant: 'both', sort_order: existing.length }).select().single()
      if (data) setTimeBlocks(prev => [...prev, data])
      setAddingBlockForPlan(null); setNewBlockTime(''); setNewBlockTitle(''); setNewBlockNote('')
    }

    const saveTimeBlock = async (id: string) => {
      if (!editingBlockData) return
      setTimeBlocks(prev => prev.map(b => b.id === id ? { ...b, ...editingBlockData } : b))
      await supabase.from('time_blocks').update({ ...editingBlockData, updated_at: new Date().toISOString() }).eq('id', id)
      setEditingBlockId(null); setEditingBlockData(null)
    }

    const deleteTimeBlock = async (id: string) => {
      setTimeBlocks(prev => prev.filter(b => b.id !== id))
      setBlockOptions(prev => prev.filter(o => o.time_block_id !== id))
      await supabase.from('time_blocks').delete().eq('id', id)
    }

    const moveBlockUp = async (blocks: TimeBlock[], index: number) => {
      if (index === 0) return
      const a = blocks[index], b = blocks[index - 1]
      const ao = a.sort_order, bo = b.sort_order
      setTimeBlocks(prev => prev.map(bl => bl.id === a.id ? { ...bl, sort_order: bo } : bl.id === b.id ? { ...bl, sort_order: ao } : bl))
      await Promise.all([supabase.from('time_blocks').update({ sort_order: bo }).eq('id', a.id), supabase.from('time_blocks').update({ sort_order: ao }).eq('id', b.id)])
    }

    const addBlockOption = async (blockId: string) => {
      if (!newOptionLabel.trim()) return
      const existing = blockOptions.filter(o => o.time_block_id === blockId)
      const { data } = await supabase.from('block_options').insert({ time_block_id: blockId, label: newOptionLabel.trim(), sort_order: existing.length }).select().single()
      if (data) setBlockOptions(prev => [...prev, data])
      setAddingOptionForBlock(null); setNewOptionLabel('')
    }

    const saveOption = async (id: string, label: string) => {
      setBlockOptions(prev => prev.map(o => o.id === id ? { ...o, label } : o))
      await supabase.from('block_options').update({ label, updated_at: new Date().toISOString() }).eq('id', id)
      setEditingOptionId(null)
    }

    const deleteOption = async (id: string) => {
      setBlockOptions(prev => prev.filter(o => o.id !== id))
      await supabase.from('block_options').delete().eq('id', id)
    }

    const moveOptionUp = async (options: BlockOption[], index: number) => {
      if (index === 0) return
      const a = options[index], b = options[index - 1]
      const ao = a.sort_order, bo = b.sort_order
      setBlockOptions(prev => prev.map(o => o.id === a.id ? { ...o, sort_order: bo } : o.id === b.id ? { ...o, sort_order: ao } : o))
      await Promise.all([supabase.from('block_options').update({ sort_order: bo }).eq('id', a.id), supabase.from('block_options').update({ sort_order: ao }).eq('id', b.id)])
    }

    const renderShoppingList = (store: 'costco' | 'publix') => {
      const categories = getCategories(store)
      const storeLabel = store === 'costco' ? '🛒 Costco' : '🛒 Publix'
      const uncheckedCount = shoppingItems.filter(i => i.store === store && !i.checked).length
      return (
        <div className="bg-[#fffdf9] rounded-3xl p-4 border border-[#f0d9d0] flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-bold text-[#3d2c2c]">{storeLabel}</div>
              <div className="text-xs text-[#b8958a]">{uncheckedCount} remaining</div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => { setAddingCategory(store); setNewCategoryName('') }}
                className="text-xs bg-[#fdf0ec] text-[#e8917a] border border-[#f0d9d0] rounded-xl px-2.5 py-1 hover:bg-[#fce4dc] transition-colors">+ Category</button>
              <button onClick={() => resetStore(store)}
                className="text-xs bg-[#fdf0ec] text-[#e8917a] border border-[#f0d9d0] rounded-xl px-2.5 py-1 hover:bg-[#fce4dc] transition-colors">Reset ↺</button>
            </div>
          </div>
          {addingCategory === store && (
            <div className="flex gap-2">
              <input autoFocus value={newCategoryName} onChange={e => setNewCategoryName(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { addCategory(store, newCategoryName); setAddingCategory(null) } if (e.key === 'Escape') setAddingCategory(null) }}
                className="flex-1 bg-[#fdf0ec] rounded-xl px-3 py-1.5 text-sm border border-[#f0d9d0] text-[#3d2c2c] outline-none focus:border-[#e8917a]" placeholder="Category name..." />
              <button onClick={() => { addCategory(store, newCategoryName); setAddingCategory(null) }} className="text-xs bg-[#e8917a] text-white rounded-xl px-3 py-1.5">Add</button>
              <button onClick={() => setAddingCategory(null)} className="text-xs text-[#b8958a] px-2">✕</button>
            </div>
          )}
          {categories.map((cat, catIndex) => {
            const catItems = shoppingItems.filter(i => i.store === store && i.category === cat && !i.checked).sort((a, b) => a.sort_order - b.sort_order)
            return (
              <div key={cat}>
                <div className="flex items-center gap-1 mb-1.5">
                  <button onClick={() => moveCategoryUp(store, categories, catIndex)} className="text-[#b8958a] hover:text-[#3d2c2c] text-xs leading-none px-0.5">▲</button>
                  <button onClick={() => moveCategoryDown(store, categories, catIndex)} className="text-[#b8958a] hover:text-[#3d2c2c] text-xs leading-none px-0.5">▼</button>
                  <span className="text-xs font-semibold text-[#7a5c5c] uppercase tracking-wide flex-1">{cat}</span>
                  <button onClick={() => { setAddingShoppingItem({ store, category: cat }); setNewShoppingName('') }}
                    className="text-[10px] text-[#e8917a] hover:text-[#d4745d] transition-colors">+ add</button>
                </div>
                <div className="space-y-1 pl-5">
                  {catItems.map((item, idx) => (
                    <div key={item.id} className="flex items-center gap-1.5 group">
                      <input type="checkbox" checked={false} onChange={() => checkItem(item)}
                        className="w-4 h-4 rounded border-[#e8917a] accent-[#e8917a] shrink-0 cursor-pointer" />
                      {editingShoppingId === item.id ? (
                        <input autoFocus value={editingShoppingName}
                          onChange={e => setEditingShoppingName(e.target.value)}
                          onBlur={() => saveShoppingName(item.id, editingShoppingName)}
                          onKeyDown={e => { if (e.key === 'Enter') saveShoppingName(item.id, editingShoppingName); if (e.key === 'Escape') setEditingShoppingId(null) }}
                          className="flex-1 bg-[#fdf0ec] rounded-lg px-2 py-0.5 text-sm border border-[#e8917a] text-[#3d2c2c] outline-none" />
                      ) : (
                        <span className="flex-1 text-sm text-[#3d2c2c] cursor-pointer" onDoubleClick={() => { setEditingShoppingId(item.id); setEditingShoppingName(item.name) }}>{item.name}</span>
                      )}
                      <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => moveItemUp(catItems, idx)} className="text-[10px] text-[#b8958a] hover:text-[#3d2c2c] px-0.5">▲</button>
                        <button onClick={() => moveItemDown(catItems, idx)} className="text-[10px] text-[#b8958a] hover:text-[#3d2c2c] px-0.5">▼</button>
                        <button onClick={() => { setEditingShoppingId(item.id); setEditingShoppingName(item.name) }} className="text-[10px] text-[#b8958a] hover:text-[#e8917a] px-0.5">✏</button>
                        <button onClick={() => moveItemToStore(item, store === 'costco' ? 'publix' : 'costco')} className="text-[10px] text-[#b8958a] hover:text-[#4caf7d] px-0.5" title={store === 'costco' ? 'Move to Publix' : 'Move to Costco'}>{store === 'costco' ? 'P↔' : 'C↔'}</button>
                        <button onClick={() => deleteShoppingItem(item.id)} className="text-[10px] text-[#b8958a] hover:text-red-400 px-0.5">✕</button>
                      </div>
                    </div>
                  ))}
                  {addingShoppingItem?.store === store && addingShoppingItem.category === cat ? (
                    <div className="flex gap-1.5 items-center">
                      <div className="w-4 shrink-0" />
                      <input autoFocus value={newShoppingName} onChange={e => setNewShoppingName(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') { addShoppingItem(store, cat, newShoppingName); setAddingShoppingItem(null) } if (e.key === 'Escape') setAddingShoppingItem(null) }}
                        className="flex-1 bg-[#fdf0ec] rounded-lg px-2 py-0.5 text-sm border border-[#f0d9d0] text-[#3d2c2c] outline-none focus:border-[#e8917a]" placeholder="Item name..." />
                      <button onClick={() => { addShoppingItem(store, cat, newShoppingName); setAddingShoppingItem(null) }} className="text-xs bg-[#e8917a] text-white rounded-lg px-2 py-0.5">Add</button>
                      <button onClick={() => setAddingShoppingItem(null)} className="text-[10px] text-[#b8958a]">✕</button>
                    </div>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      )
    }

    const renderDayCard = (plan: DayPlan) => {
      const isEditing = editingDayPlanId === plan.id
      const target = dayTargets.find(t => t.day_plan_id === plan.id)
      const isNonPickle = plan.label.includes('Non-Pickle')
      const planBlocks = timeBlocks
        .filter(b => b.day_plan_id === plan.id)
        .filter(b => {
          if (!isNonPickle) return true
          const v = b.variant ?? 'both'
          if (v === 'both') return true
          if (v === 'home') return nonPickleVariant === 'home'
          if (v === 'work') return nonPickleVariant === 'work'
          return true
        })
        .sort((a, b) => a.sort_order - b.sort_order)

      return (
        <div key={plan.id} className="bg-[#fffdf9] rounded-3xl p-4 border border-[#f0d9d0] flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-sm font-bold text-[#3d2c2c]">{plan.emoji} {plan.label}</div>
              <div className="text-xs text-[#b8958a]">{plan.days}</div>
              {target && (
                <div className="text-xs text-[#7a5c5c] mt-0.5">
                  💧 {target.bottles_target} bottles · ⚡ {target.packets_target} packets{target.protein_g ? ` · ${target.protein_g}g protein` : ''}{target.cal_floor ? ` · ${target.cal_floor} cal floor` : ''}
                </div>
              )}
            </div>
            <div className="flex gap-1.5 shrink-0 flex-wrap justify-end">
              {isNonPickle && (
                <div className="flex rounded-xl overflow-hidden border border-[#f0d9d0] text-[10px]">
                  <button onClick={() => setNonPickleVariant('home')} className={`px-2 py-1 transition-colors ${nonPickleVariant === 'home' ? 'bg-[#e8917a] text-white' : 'text-[#7a5c5c] hover:bg-[#fdf0ec]'}`}>🏠 Home</button>
                  <button onClick={() => setNonPickleVariant('work')} className={`px-2 py-1 transition-colors ${nonPickleVariant === 'work' ? 'bg-[#e8917a] text-white' : 'text-[#7a5c5c] hover:bg-[#fdf0ec]'}`}>💼 Work</button>
                </div>
              )}
              <button onClick={() => setEditingDayPlanId(isEditing ? null : plan.id)}
                className={`text-xs px-2.5 py-1 rounded-xl border transition-colors ${isEditing ? 'bg-[#e8917a] text-white border-[#e8917a]' : 'bg-[#fdf0ec] text-[#e8917a] border-[#f0d9d0] hover:bg-[#fce4dc]'}`}>
                {isEditing ? 'Done ✓' : '✏ Edit'}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {planBlocks.map((block, blockIdx) => {
              const options = blockOptions.filter(o => o.time_block_id === block.id).sort((a, b) => a.sort_order - b.sort_order)
              const isEditingBlock = editingBlockId === block.id
              return (
                <div key={block.id} className="border-l-2 border-[#f0d9d0] pl-3">
                  {isEditingBlock && editingBlockData ? (
                    <div className="space-y-1.5 bg-[#fdf0ec] rounded-xl p-2">
                      <div className="flex gap-1.5">
                        <input value={editingBlockData.time} onChange={e => setEditingBlockData({ ...editingBlockData, time: e.target.value })}
                          className="w-16 bg-white rounded-lg px-2 py-1 text-xs border border-[#f0d9d0] text-[#3d2c2c] outline-none focus:border-[#e8917a]" placeholder="Time" />
                        <input value={editingBlockData.title} onChange={e => setEditingBlockData({ ...editingBlockData, title: e.target.value })}
                          className="flex-1 bg-white rounded-lg px-2 py-1 text-xs border border-[#f0d9d0] text-[#3d2c2c] outline-none focus:border-[#e8917a]" placeholder="Title" />
                      </div>
                      <input value={editingBlockData.note} onChange={e => setEditingBlockData({ ...editingBlockData, note: e.target.value })}
                        className="w-full bg-white rounded-lg px-2 py-1 text-xs border border-[#f0d9d0] text-[#3d2c2c] outline-none focus:border-[#e8917a]" placeholder="Note (optional)" />
                      <div className="flex gap-1.5">
                        <button onClick={() => saveTimeBlock(block.id)} className="text-xs bg-[#e8917a] text-white rounded-lg px-3 py-1">Save</button>
                        <button onClick={() => { setEditingBlockId(null); setEditingBlockData(null) }} className="text-xs text-[#b8958a]">Cancel</button>
                        <button onClick={() => { deleteTimeBlock(block.id); setEditingBlockId(null) }} className="text-xs text-red-400 ml-auto">Delete block</button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-center gap-2">
                        {isEditing && (
                          <div className="flex gap-0.5">
                            <button onClick={() => moveBlockUp(planBlocks, blockIdx)} className="text-[10px] text-[#b8958a] hover:text-[#3d2c2c]">▲</button>
                            <button onClick={() => moveBlockUp(planBlocks, blockIdx + 1)} className="text-[10px] text-[#b8958a] hover:text-[#3d2c2c]">▼</button>
                          </div>
                        )}
                        <span className="text-xs font-semibold text-[#e8917a]">{block.time}</span>
                        <span className="text-xs font-medium text-[#3d2c2c]">{block.title}</span>
                        {isEditing && (
                          <button onClick={() => { setEditingBlockId(block.id); setEditingBlockData({ time: block.time, title: block.title, note: block.note ?? '' }) }}
                            className="text-[10px] text-[#b8958a] hover:text-[#e8917a] ml-auto">✏</button>
                        )}
                      </div>
                      {block.note && <div className="text-[11px] text-[#7a5c5c] mt-0.5 italic">{block.note}</div>}
                      {options.length > 0 && (
                        <div className="mt-1 space-y-0.5 pl-2">
                          {options.map((opt, optIdx) => (
                            <div key={opt.id} className="flex items-center gap-1 group">
                              {isEditing && (
                                <div className="flex gap-0.5">
                                  <button onClick={() => moveOptionUp(options, optIdx)} className="text-[9px] text-[#b8958a] hover:text-[#3d2c2c]">▲</button>
                                  <button onClick={() => moveOptionUp(options, optIdx + 1)} className="text-[9px] text-[#b8958a] hover:text-[#3d2c2c]">▼</button>
                                </div>
                              )}
                              <span className="text-[#b8958a] text-[10px] shrink-0">·</span>
                              {editingOptionId === opt.id ? (
                                <input autoFocus value={editingOptionLabel}
                                  onChange={e => setEditingOptionLabel(e.target.value)}
                                  onBlur={() => saveOption(opt.id, editingOptionLabel)}
                                  onKeyDown={e => { if (e.key === 'Enter') saveOption(opt.id, editingOptionLabel); if (e.key === 'Escape') setEditingOptionId(null) }}
                                  className="flex-1 bg-[#fdf0ec] rounded px-1.5 py-0.5 text-xs border border-[#e8917a] text-[#3d2c2c] outline-none" />
                              ) : (
                                <span className="text-[11px] text-[#7a5c5c] flex-1">{opt.label}</span>
                              )}
                              {isEditing && (
                                <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <button onClick={() => { setEditingOptionId(opt.id); setEditingOptionLabel(opt.label) }} className="text-[9px] text-[#b8958a] hover:text-[#e8917a]">✏</button>
                                  <button onClick={() => deleteOption(opt.id)} className="text-[9px] text-[#b8958a] hover:text-red-400">✕</button>
                                </div>
                              )}
                            </div>
                          ))}
                          {isEditing && (
                            addingOptionForBlock === block.id ? (
                              <div className="flex gap-1 items-center pl-4 mt-1">
                                <input autoFocus value={newOptionLabel} onChange={e => setNewOptionLabel(e.target.value)}
                                  onKeyDown={e => { if (e.key === 'Enter') addBlockOption(block.id); if (e.key === 'Escape') setAddingOptionForBlock(null) }}
                                  className="flex-1 bg-[#fdf0ec] rounded px-2 py-0.5 text-xs border border-[#f0d9d0] outline-none focus:border-[#e8917a] text-[#3d2c2c]" placeholder="Option..." />
                                <button onClick={() => addBlockOption(block.id)} className="text-[10px] bg-[#e8917a] text-white rounded px-2 py-0.5">Add</button>
                                <button onClick={() => setAddingOptionForBlock(null)} className="text-[10px] text-[#b8958a]">✕</button>
                              </div>
                            ) : (
                              <button onClick={() => { setAddingOptionForBlock(block.id); setNewOptionLabel('') }}
                                className="text-[10px] text-[#e8917a] hover:text-[#d4745d] pl-4 mt-0.5">+ option</button>
                            )
                          )}
                        </div>
                      )}
                      {isEditing && options.length === 0 && (
                        addingOptionForBlock === block.id ? (
                          <div className="flex gap-1 items-center pl-2 mt-1">
                            <input autoFocus value={newOptionLabel} onChange={e => setNewOptionLabel(e.target.value)}
                              onKeyDown={e => { if (e.key === 'Enter') addBlockOption(block.id); if (e.key === 'Escape') setAddingOptionForBlock(null) }}
                              className="flex-1 bg-[#fdf0ec] rounded px-2 py-0.5 text-xs border border-[#f0d9d0] outline-none focus:border-[#e8917a] text-[#3d2c2c]" placeholder="Option..." />
                            <button onClick={() => addBlockOption(block.id)} className="text-[10px] bg-[#e8917a] text-white rounded px-2 py-0.5">Add</button>
                            <button onClick={() => setAddingOptionForBlock(null)} className="text-[10px] text-[#b8958a]">✕</button>
                          </div>
                        ) : (
                          <button onClick={() => { setAddingOptionForBlock(block.id); setNewOptionLabel('') }}
                            className="text-[10px] text-[#e8917a] hover:text-[#d4745d] pl-2 mt-0.5">+ option</button>
                        )
                      )}
                    </div>
                  )}
                </div>
              )
            })}
            {isEditing && (
              addingBlockForPlan === plan.id ? (
                <div className="bg-[#fdf0ec] rounded-xl p-3 space-y-2">
                  <div className="flex gap-2">
                    <input value={newBlockTime} onChange={e => setNewBlockTime(e.target.value)}
                      className="w-16 bg-white rounded-lg px-2 py-1.5 text-xs border border-[#f0d9d0] text-[#3d2c2c] outline-none focus:border-[#e8917a]" placeholder="Time" />
                    <input value={newBlockTitle} onChange={e => setNewBlockTitle(e.target.value)}
                      className="flex-1 bg-white rounded-lg px-2 py-1.5 text-xs border border-[#f0d9d0] text-[#3d2c2c] outline-none focus:border-[#e8917a]" placeholder="Title" />
                  </div>
                  <input value={newBlockNote} onChange={e => setNewBlockNote(e.target.value)}
                    className="w-full bg-white rounded-lg px-2 py-1.5 text-xs border border-[#f0d9d0] text-[#3d2c2c] outline-none focus:border-[#e8917a]" placeholder="Note (optional)" />
                  <div className="flex gap-2">
                    <button onClick={() => addTimeBlock(plan.id)} className="text-xs bg-[#e8917a] text-white rounded-lg px-3 py-1.5">Add Block</button>
                    <button onClick={() => setAddingBlockForPlan(null)} className="text-xs text-[#b8958a]">Cancel</button>
                  </div>
                </div>
              ) : (
                <button onClick={() => { setAddingBlockForPlan(plan.id); setNewBlockTime(''); setNewBlockTitle(''); setNewBlockNote('') }}
                  className="text-xs text-[#e8917a] hover:text-[#d4745d] transition-colors py-1">+ Add time block</button>
              )
            )}
          </div>
        </div>
      )
    }

    return (
      <div className="space-y-4 pb-24 md:pb-6">
        {/* Hydration tracker */}
        <div className="bg-[#fffdf9] rounded-3xl p-4 border border-[#f0d9d0]">
          <div className="text-xs uppercase tracking-[0.28em] text-[#b8958a] mb-3">Hydration Today</div>
          <div className="flex flex-wrap gap-4 items-start">
            <div className="flex-1 min-w-[140px]">
              <div className="text-[10px] text-[#b8958a] uppercase mb-1">Day type</div>
              <div className="flex flex-wrap gap-1.5">
                {dayPlans.sort((a, b) => a.sort_order - b.sort_order).map(p => (
                  <button key={p.id} onClick={() => setActiveDayPlanId(activeDayPlanId === p.id ? null : p.id)}
                    className={`text-xs px-2.5 py-1 rounded-xl border transition-colors ${activeDayPlanId === p.id ? 'bg-[#e8917a] text-white border-[#e8917a]' : 'bg-white border-[#f0d9d0] text-[#7a5c5c] hover:bg-[#fdf0ec]'}`}>
                    {p.emoji} {p.label.split('/')[0].trim()}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-6">
              <div className="text-center">
                <div className="text-[10px] text-[#b8958a] uppercase mb-1">💧 Bottles</div>
                <div className="flex items-center gap-2">
                  <button onClick={() => adjustHydration('bottles_count', -1)} className="w-7 h-7 rounded-full bg-[#fdf0ec] text-[#e8917a] font-bold text-sm hover:bg-[#fce4dc] transition-colors">−</button>
                  <div className="text-center">
                    <div className="text-xl font-bold text-[#3d2c2c]">{hydrationLog?.bottles_count ?? 0}</div>
                    {activeDayTarget && <div className="text-[10px] text-[#b8958a]">of {activeDayTarget.bottles_target}</div>}
                  </div>
                  <button onClick={() => adjustHydration('bottles_count', 1)} className="w-7 h-7 rounded-full bg-[#fdf0ec] text-[#e8917a] font-bold text-sm hover:bg-[#fce4dc] transition-colors">+</button>
                </div>
              </div>
              <div className="text-center">
                <div className="text-[10px] text-[#b8958a] uppercase mb-1">⚡ Packets</div>
                <div className="flex items-center gap-2">
                  <button onClick={() => adjustHydration('packets_count', -1)} className="w-7 h-7 rounded-full bg-[#fdf0ec] text-[#e8917a] font-bold text-sm hover:bg-[#fce4dc] transition-colors">−</button>
                  <div className="text-center">
                    <div className="text-xl font-bold text-[#3d2c2c]">{hydrationLog?.packets_count ?? 0}</div>
                    {activeDayTarget && <div className="text-[10px] text-[#b8958a]">of {activeDayTarget.packets_target} max</div>}
                  </div>
                  <button onClick={() => adjustHydration('packets_count', 1)} className="w-7 h-7 rounded-full bg-[#fdf0ec] text-[#e8917a] font-bold text-sm hover:bg-[#fce4dc] transition-colors">+</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Day cards — 3 side by side on desktop */}
        <div className="text-xs uppercase tracking-[0.28em] text-[#b8958a]">Day Plans</div>
        <div className="grid gap-4 md:grid-cols-3">
          {dayPlans.sort((a, b) => a.sort_order - b.sort_order).map(plan => renderDayCard(plan))}
        </div>

        {/* Shopping lists */}
        <div className="text-xs uppercase tracking-[0.28em] text-[#b8958a] pt-2">Shopping Lists</div>
        <div className="grid gap-4 md:grid-cols-2">
          {renderShoppingList('costco')}
          {renderShoppingList('publix')}
        </div>
      </div>
    )
  }

  const TAB_META: Record<string, { label: string; shortLabel: string; icon: string }> = {
    'today':       { label: 'Today',       shortLabel: 'Today',    icon: '⌂' },
    'week':        { label: 'This Week',   shortLabel: 'Week',     icon: '◎' },
    'life-admin':  { label: 'Life Admin',  shortLabel: 'Admin',    icon: '☑' },
    'parking-lot': { label: 'Parking Lot', shortLabel: 'Ideas',    icon: '◆' },
    'roadmap':     { label: 'Road Map',    shortLabel: 'Road Map', icon: '▲' },
    'library':     { label: 'Library',     shortLabel: 'Library',  icon: '📚' },
    'financial':   { label: 'Money',       shortLabel: 'Money',    icon: '💰' },
    'calendar':    { label: 'Calendar',    shortLabel: 'Calendar', icon: '◻' },
    'thumb-equity':{ label: 'Thumb Equity',shortLabel: 'Thumb',    icon: '♡' },
    'nutrition':   { label: 'Nutrition',   shortLabel: 'Nutrition',icon: '🥗' },
  }

  // ---------- My List (Home) ----------
  const myListOf = (key: string) => myList.filter(i => !i.done && !i.top_rank && (i.list_key || 'todo') === key).sort((a, b) => a.sort_order - b.sort_order)
  const myOpen = myListOf('todo')
  const myWorking = myListOf('working')
  const myLater = myListOf('later')
  const moveMyToList = (item: MyListItem, key: string) => { const others = myListOf(key); updateMyItem(item.id, { list_key: key, top_rank: null, sort_order: others.length ? Math.max(...others.map(o => o.sort_order)) + 1 : 0 }) }
  const myTop3 = myList.filter(i => !i.done && i.top_rank).sort((a, b) => (a.top_rank || 0) - (b.top_rank || 0))
  const addToTop3 = (id: string) => {
    if (myTop3.length >= 3 || myTop3.some(t => t.id === id)) return
    updateMyItem(id, { top_rank: myTop3.length + 1 })
  }
  const setTop3Order = (ordered: MyListItem[]) => {
    ordered.forEach((t, i) => { if (t.top_rank !== i + 1) updateMyItem(t.id, { top_rank: i + 1 }) })
  }
  const moveTop3 = (id: string, dir: -1 | 1) => {
    const arr = [...myTop3]; const i = arr.findIndex(t => t.id === id); const j = i + dir
    if (i < 0 || j < 0 || j >= arr.length) return
    ;[arr[i], arr[j]] = [arr[j], arr[i]]; setTop3Order(arr)
  }
  const dropTop3 = (targetId: string) => {
    if (!myDragId || myDragId === targetId) return
    const arr = [...myTop3]; const from = arr.findIndex(t => t.id === myDragId); const to = arr.findIndex(t => t.id === targetId)
    if (to < 0) return
    if (from < 0) {
      // dragged from My List onto a Top 3 row: take that spot if there's room
      if (arr.length >= 3) return
      const it = myList.find(m => m.id === myDragId); if (!it) return
      arr.splice(to, 0, it); setTop3Order(arr); return
    }
    const [m] = arr.splice(from, 1); arr.splice(to, 0, m); setTop3Order(arr)
  }
  const removeFromTop3 = async (id: string) => {
    const rest = myTop3.filter(t => t.id !== id)
    const minOrder = myOpen.length ? Math.min(...myOpen.map(i => i.sort_order)) - 1 : 0
    await updateMyItem(id, { top_rank: null, sort_order: minOrder })
    rest.forEach((t, i) => { if (t.top_rank !== i + 1) updateMyItem(t.id, { top_rank: i + 1 }) })
  }
  const myDone = myList.filter(i => i.done).sort((a, b) => (b.done_at || '').localeCompare(a.done_at || ''))
  const saveMyOrder = async (ordered: MyListItem[]) => {
    const withOrder = ordered.map((i, idx) => ({ ...i, sort_order: idx }))
    setMyList(prev => prev.map(p => withOrder.find(w => w.id === p.id) || p))
    await Promise.all(withOrder.map(i => supabase.from('my_list').update({ sort_order: i.sort_order, updated_at: new Date().toISOString() }).eq('id', i.id)))
  }
  const moveMyItem = (id: string, dir: -1 | 1) => {
    const it = myList.find(x => x.id === id); const arr = [...myListOf(it?.list_key || 'todo')]; const i = arr.findIndex(x => x.id === id); const j = i + dir
    if (i < 0 || j < 0 || j >= arr.length) return
    ;[arr[i], arr[j]] = [arr[j], arr[i]]; saveMyOrder(arr)
  }
  const dropMyItem = (targetId: string) => {
    if (!myDragId || myDragId === targetId) return
    const target = myList.find(x => x.id === targetId); const dragged = myList.find(x => x.id === myDragId)
    if (!target || !dragged) return
    const key = target.list_key || 'todo'
    if ((dragged.list_key || 'todo') !== key) {
      const arr = myListOf(key).filter(x => x.id !== dragged.id); const to = arr.findIndex(x => x.id === targetId)
      arr.splice(to, 0, { ...dragged, list_key: key, top_rank: null })
      updateMyItem(dragged.id, { list_key: key, top_rank: null }); saveMyOrder(arr); return
    }
    const arr = [...myListOf(key)]; const from = arr.findIndex(x => x.id === myDragId); const to = arr.findIndex(x => x.id === targetId)
    if (from < 0 || to < 0) return
    const [m] = arr.splice(from, 1); arr.splice(to, 0, m); saveMyOrder(arr)
  }
  const addMyItemTo = async (key: string) => {
    const title = (myAddText[key] || '').trim(); if (!title) return
    setMyAddText(prev => ({ ...prev, [key]: '' }))
    const arr = myListOf(key)
    const minOrder = arr.length ? Math.min(...arr.map(i => i.sort_order)) - 1 : 0
    const { data, error } = await supabase.from('my_list').insert({ title, sort_order: minOrder, source: 'me', list_key: key }).select().single()
    if (error || !data) { alert('Could not save, please try again.'); setMyAddText(prev => ({ ...prev, [key]: title })); return }
    setMyList(prev => [...prev, data as MyListItem])
  }
  const renderMyAdd = (key: string, placeholder: string) => (
    <div className="flex gap-2 mt-3">
      <input value={myAddText[key] || ''} onChange={e => setMyAddText(prev => ({ ...prev, [key]: e.target.value }))} onKeyDown={e => { if (e.key === 'Enter') addMyItemTo(key) }}
        placeholder={placeholder} className="flex-1 min-w-0 text-sm border border-[#f0d9d0] rounded-xl px-3 py-2 bg-white text-[#3d2c2c] outline-none focus:border-[#e8917a]" />
      {(myAddText[key] || '').trim() && <button onClick={() => addMyItemTo(key)} className="px-4 py-2 rounded-xl bg-[#e8917a] text-white text-sm font-medium hover:bg-[#d4745d] transition-colors">Add</button>}
    </div>
  )
  const addMyItem = async () => {
    const title = myListNew.trim(); if (!title) return
    setMyListNew('')
    const minOrder = myOpen.length ? Math.min(...myOpen.map(i => i.sort_order)) - 1 : 0
    const { data, error } = await supabase.from('my_list').insert({ title, sort_order: minOrder, source: 'me', list_key: 'todo' }).select().single()
    if (error || !data) { alert('Could not save, please try again.'); setMyListNew(title); return }
    setMyList(prev => [...prev, data as MyListItem])
  }
  const updateMyItem = async (id: string, patch: Partial<MyListItem>) => {
    setMyList(prev => prev.map(i => i.id === id ? { ...i, ...patch } : i))
    await supabase.from('my_list').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id)
  }
  const toggleMyItem = (item: MyListItem) => {
    if (item.done) { updateMyItem(item.id, { done: false, done_at: null }); return }
    updateMyItem(item.id, { done: true, done_at: new Date().toISOString(), top_rank: null })
    if (item.top_rank) myTop3.filter(t => t.id !== item.id).forEach((t, i) => { if (t.top_rank !== i + 1) updateMyItem(t.id, { top_rank: i + 1 }) })
  }
  const deleteMyItem = async (item: MyListItem) => {
    if (!confirm(`Delete "${item.title}"?`)) return
    setMyList(prev => prev.filter(i => i.id !== item.id))
    await supabase.from('my_list').delete().eq('id', item.id)
  }
  const dueTag = (d: string) => {
    const due = new Date(d + 'T12:00:00'); const today = new Date(); today.setHours(12, 0, 0, 0)
    const days = Math.round((due.getTime() - today.getTime()) / 86400000)
    const label = due.toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' })
    const soon = days <= 2
    return <span className={`text-[11px] px-2 py-0.5 rounded-full shrink-0 ${soon ? 'bg-[#fde4e4] text-[#b42318]' : 'bg-[#f3ede9] text-[#7a5c5c]'}`}>{days < 0 ? 'overdue' : 'due'} {label}</span>
  }
  const renderMyRow = (item: MyListItem, idx: number) => (
    <div key={item.id}
      draggable={!item.done && myListEditId !== item.id}
      onDragStart={e => { e.stopPropagation(); setMyDragId(item.id) }}
      onDragOver={e => { e.preventDefault(); if (myDragId && myOverId !== item.id) setMyOverId(item.id) }}
      onDrop={e => { e.preventDefault(); dropMyItem(item.id); setMyDragId(null); setMyOverId(null) }}
      onDragEnd={() => { setMyDragId(null); setMyOverId(null) }}
      className={`group flex items-start gap-2 px-2 py-2 rounded-xl transition-colors ${myOverId === item.id && myDragId !== item.id ? 'bg-[#fdf0ec] ring-1 ring-[#e8917a]' : 'hover:bg-[#fdf6f3]'} ${myDragId === item.id ? 'opacity-40' : ''}`}>
      {!item.done && (
        <div className="flex flex-col items-center shrink-0 pt-0.5">
          <button onClick={() => moveMyItem(item.id, -1)} disabled={idx === 0} className="text-[10px] leading-none text-[#c9aea5] hover:text-[#3d2c2c] disabled:opacity-20">▲</button>
          <span className="text-[#d8c2ba] text-xs leading-none cursor-grab select-none hidden md:block">⋮⋮</span>
          <button onClick={() => moveMyItem(item.id, 1)} disabled={idx === myListOf(item.list_key || 'todo').length - 1} className="text-[10px] leading-none text-[#c9aea5] hover:text-[#3d2c2c] disabled:opacity-20">▼</button>
        </div>
      )}
      <input type="checkbox" checked={item.done} onChange={() => toggleMyItem(item)} className="mt-1 w-4 h-4 accent-[#e8917a] shrink-0 cursor-pointer" />
      <div className="flex-1 min-w-0">
        {myListEditId === item.id ? (
          <input autoFocus defaultValue={item.title}
            onBlur={e => { const v = e.target.value.trim(); setMyListEditId(null); if (v && v !== item.title) updateMyItem(item.id, { title: v }) }}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setMyListEditId(null) }}
            className="w-full text-sm text-[#3d2c2c] bg-white border border-[#f0d9d0] rounded-lg px-2 py-1 outline-none" />
        ) : (
          <div className="flex items-center gap-2 flex-wrap">
            <span onClick={() => !item.done && setMyListEditId(item.id)} className={`text-sm break-words ${item.done ? 'line-through text-[#b8958a]' : 'text-[#3d2c2c] cursor-text'}`}>{item.title}</span>
            {item.source === 'river' && <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#eef2ff] text-[#4f46e5] shrink-0">from email</span>}
            {item.due_date && !item.done && dueTag(item.due_date)}
          </div>
        )}
        {item.notes && !item.done && <div className="text-xs text-[#b8958a] mt-0.5 break-words">{item.notes}</div>}
        {myListDateId === item.id && (
          <div className="flex items-center gap-2 mt-1">
            <input type="date" defaultValue={item.due_date || ''} onChange={e => updateMyItem(item.id, { due_date: e.target.value || null })}
              className="text-xs border border-[#f0d9d0] rounded-lg px-2 py-1 bg-white text-[#3d2c2c]" />
            {item.due_date && <button onClick={() => { updateMyItem(item.id, { due_date: null }); setMyListDateId(null) }} className="text-xs text-[#b8958a] hover:text-[#3d2c2c]">No deadline</button>}
            <button onClick={() => setMyListDateId(null)} className="text-xs text-[#e8917a]">Done</button>
          </div>
        )}
      </div>
      {!item.done && (item.list_key || 'todo') === 'todo' && (
        <button onClick={() => moveMyToList(item, 'working')} title="Move to Working on" className="text-[11px] text-[#c9aea5] hover:text-[#3d2c2c] shrink-0 pt-0.5">↓</button>
      )}
      {!item.done && (item.list_key || 'todo') !== 'todo' && (
        <button onClick={() => moveMyToList(item, 'todo')} title="Move to My list" className="text-[11px] text-[#c9aea5] hover:text-[#3d2c2c] shrink-0 pt-0.5">↑</button>
      )}
      {!item.done && (item.list_key || 'todo') !== 'later' && (
        <button onClick={() => moveMyToList(item, 'later')} title="Move to Later" className="text-[11px] text-[#c9aea5] hover:text-[#3d2c2c] shrink-0 pt-0.5">⏳</button>
      )}
      {!item.done && myTop3.length < 3 && (
        <button onClick={() => addToTop3(item.id)} title="Add to today's top 3"
          className="text-xs text-[#c9aea5] hover:text-[#e8917a] shrink-0 pt-0.5">☆</button>
      )}
      {!item.done && (
        <button onClick={() => setMyListDateId(myListDateId === item.id ? null : item.id)} title="Add a real deadline"
          className="text-xs text-[#c9aea5] hover:text-[#3d2c2c] shrink-0 pt-0.5">📅</button>
      )}
      <button onClick={() => deleteMyItem(item)} title="Delete" className="text-sm text-[#d8c2ba] hover:text-[#b42318] shrink-0 md:opacity-0 md:group-hover:opacity-100 transition-opacity">×</button>
    </div>
  )
  const HOME_COLORS: Record<string, { main: string; tint: string; label: string }> = {
    STRYKER:  { main: '#15803D', tint: '#DFF5E6', label: 'Stryker' },
    MAVERICK: { main: '#7E22CE', tint: '#F0E6FF', label: 'Maverick' },
    CANNON:   { main: '#BE123C', tint: '#FDE4EA', label: 'Cannon' },
    MISSILE:  { main: '#1D4ED8', tint: '#E3EEFF', label: 'Missile' },
    FAMILY:   { main: '#A16207', tint: '#FEF3C7', label: 'Family' },
    SCHOOL:   { main: '#DB2777', tint: '#FFE4F3', label: 'School' },
  }
  const homeColor = (folder: string) => HOME_COLORS[(folder || '').toUpperCase()] || HOME_COLORS.FAMILY
  const homeWeekDays = (() => {
    const days: { key: string; label: string }[] = []
    for (let i = 0; i < 7; i++) {
      const d = new Date(); d.setDate(d.getDate() + i)
      const key = d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
      const label = i === 0 ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', timeZone: 'America/New_York' })
      days.push({ key, label })
    }
    return days
  })()
  const homeEventTime = (t?: string) => !t ? '' : shortTime(t)
  const renderHomeView = () => {
    const todayLabel = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'America/New_York' })
    return (
    <div className="space-y-4">
      <div className="md:hidden bg-[#fffdf9] rounded-3xl px-5 py-4 border border-[#f0d9d0]">
        <div className="text-base font-semibold text-[#3d2c2c] tracking-wide">STEELE LIFE</div>
        <div className="text-xs text-[#b8958a] mt-0.5">{todayLabel}</div>
      </div>
      <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start">
        <div className="contents md:block md:space-y-4">
          {/* Today's top 3 */}
          <div
            onDragOver={e => { if (myDragId) { e.preventDefault(); setTop3Over(true) } }}
            onDragLeave={() => setTop3Over(false)}
            onDrop={e => { e.preventDefault(); if (myDragId) addToTop3(myDragId); setMyDragId(null); setMyOverId(null); setTop3Over(false) }}
            className={`order-1 md:order-none rounded-3xl p-5 border-2 transition-colors ${top3Over ? 'bg-[#fbe3da] border-[#e8917a]' : 'bg-[#fdf0ec] border-[#eab3a3]'}`}>
            <div className="flex items-baseline justify-between mb-3">
              <div className="text-xs uppercase tracking-[0.2em] font-semibold text-[#7a5c5c]">Today's top 3</div>
              <span className="text-xs text-[#b8958a]">{myTop3.length < 3 ? 'drag from your list, or tap ☆' : ''}</span>
            </div>
            {myTop3.length === 0 && <p className="text-sm text-[#b8958a] italic">Pick up to 3 things for today.</p>}
            <div className="space-y-2">
              {myTop3.map((item, i) => (
                <div key={item.id}
                  draggable={myListEditId !== item.id}
                  onDragStart={e => { e.stopPropagation(); setMyDragId(item.id) }}
                  onDragOver={e => { e.preventDefault(); e.stopPropagation(); if (myDragId && myOverId !== item.id) setMyOverId(item.id) }}
                  onDrop={e => { e.preventDefault(); e.stopPropagation(); dropTop3(item.id); setMyDragId(null); setMyOverId(null); setTop3Over(false) }}
                  onDragEnd={() => { setMyDragId(null); setMyOverId(null) }}
                  className={`group flex items-center gap-2 rounded-xl px-1 py-0.5 transition-colors ${myOverId === item.id && myDragId !== item.id ? 'bg-white ring-1 ring-[#e8917a]' : ''} ${myDragId === item.id ? 'opacity-40' : ''}`}>
                  <div className="flex flex-col items-center shrink-0">
                    <button onClick={() => moveTop3(item.id, -1)} disabled={i === 0} title="Move up" className="text-[10px] leading-none text-[#c9aea5] hover:text-[#3d2c2c] disabled:opacity-20">▲</button>
                    <span className="text-[#d8c2ba] text-xs leading-none cursor-grab select-none hidden md:block">⋮⋮</span>
                    <button onClick={() => moveTop3(item.id, 1)} disabled={i === myTop3.length - 1} title="Move down" className="text-[10px] leading-none text-[#c9aea5] hover:text-[#3d2c2c] disabled:opacity-20">▼</button>
                  </div>
                  <span className="w-6 h-6 rounded-full bg-[#e8917a] text-white text-xs font-semibold flex items-center justify-center shrink-0">{i + 1}</span>
                  {myListEditId === item.id ? (
                    <input autoFocus defaultValue={item.title}
                      onBlur={e => { const v = e.target.value.trim(); setMyListEditId(null); if (v && v !== item.title) updateMyItem(item.id, { title: v }) }}
                      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setMyListEditId(null) }}
                      className="flex-1 min-w-0 text-[15px] font-semibold text-[#3d2c2c] bg-white border border-[#f0d9d0] rounded-lg px-2 py-0.5 outline-none" />
                  ) : (
                    <span onClick={() => setMyListEditId(item.id)} title="Tap to edit" className="flex-1 min-w-0 text-[15px] font-semibold text-[#3d2c2c] break-words cursor-text">{item.title}</span>
                  )}
                  <input type="checkbox" checked={false} onChange={() => toggleMyItem(item)} title="Done" className="w-4 h-4 accent-[#e8917a] shrink-0 cursor-pointer" />
                  <button onClick={() => removeFromTop3(item.id)} title="Back to my list" className="text-sm text-[#c9aea5] hover:text-[#3d2c2c] shrink-0">×</button>
                </div>
              ))}
            </div>
          </div>
          {/* My List */}
          <div className="order-2 md:order-none bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0]">
            <div className="flex items-baseline justify-between mb-3">
              <div className="text-xs uppercase tracking-[0.2em] font-semibold text-[#7a5c5c]">My list</div>
              <span className="text-xs text-[#b8958a] shrink-0">{myOpen.length} to do</span>
            </div>
            <div className="flex gap-2 mb-3">
              <input value={myListNew} onChange={e => setMyListNew(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addMyItem() }}
                placeholder="+ Add a to-do" className="flex-1 min-w-0 text-sm border border-[#f0d9d0] rounded-xl px-3 py-2 bg-white text-[#3d2c2c] outline-none focus:border-[#e8917a]" />
              {myListNew.trim() && <button onClick={addMyItem} className="px-4 py-2 rounded-xl bg-[#e8917a] text-white text-sm font-medium hover:bg-[#d4745d] transition-colors">Add</button>}
            </div>
            <div className="space-y-0.5 divide-y divide-[#f8ece7]">
              {myOpen.length === 0 && <p className="text-sm text-[#b8958a] italic px-2 py-3">All clear.</p>}
              {myOpen.map((item, idx) => renderMyRow(item, idx))}
            </div>
            {myDone.length > 0 && (
              <div className="mt-3 pt-3 border-t border-[#f5e6e0]">
                <button onClick={() => setMyListShowDone(v => !v)} className="text-xs text-[#b8958a] hover:text-[#3d2c2c]">
                  {myListShowDone ? '▾' : '▸'} Done ({myDone.length})
                </button>
                {myListShowDone && <div className="mt-1 space-y-0.5">{myDone.map((item, idx) => renderMyRow(item, idx))}</div>}
              </div>
            )}
          </div>
          {/* Later */}
          <div className="order-3 md:order-none bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0]"
            onDragOver={e => { if (myDragId && myLater.length === 0) e.preventDefault() }}
            onDrop={e => { e.preventDefault(); if (myDragId && myLater.length === 0) { updateMyItem(myDragId, { list_key: 'later', top_rank: null, sort_order: 0 }) } setMyDragId(null); setMyOverId(null) }}>
            <button onClick={() => setMyLaterOpen(v => !v)} className="w-full flex items-baseline justify-between">
              <span className="text-xs uppercase tracking-[0.2em] font-semibold text-[#7a5c5c]">{myLaterOpen ? '▾' : '▸'} Later</span>
              <span className="text-xs text-[#b8958a] shrink-0">{myLater.length} for later</span>
            </button>
            {myLaterOpen && renderMyAdd('later', '+ Add something for later')}
            {myLaterOpen && (
              <div className="mt-3 space-y-0.5 divide-y divide-[#f8ece7]">
                {myLater.length === 0 && <p className="text-sm text-[#b8958a] italic px-2 py-3">Nothing here yet. Tap ⏳ on a to-do to save it for later.</p>}
                {myLater.map((item, idx) => renderMyRow(item, idx))}
              </div>
            )}
          </div>
          {/* Working on */}
          <div className="order-4 md:order-none bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0]"
            onDragOver={e => { if (myDragId && myWorking.length === 0) e.preventDefault() }}
            onDrop={e => { e.preventDefault(); if (myDragId && myWorking.length === 0) { updateMyItem(myDragId, { list_key: 'working', top_rank: null, sort_order: 0 }) } setMyDragId(null); setMyOverId(null) }}>
            <button onClick={() => setMyWorkingOpen(v => !v)} className="w-full flex items-baseline justify-between">
              <span className="text-xs uppercase tracking-[0.2em] font-semibold text-[#7a5c5c]">{myWorkingOpen ? '▾' : '▸'} Working on</span>
              <span className="text-xs text-[#b8958a] shrink-0">{myWorking.length} in progress</span>
            </button>
            {myWorkingOpen && renderMyAdd('working', '+ Add to Working on')}
            {myWorkingOpen && (
              <div className="mt-3 space-y-0.5 divide-y divide-[#f8ece7]">
                {myWorking.length === 0 && <p className="text-sm text-[#b8958a] italic px-2 py-3">Nothing here yet. Tap ↓ on a to-do to move it here.</p>}
                {myWorking.map((item, idx) => renderMyRow(item, idx))}
              </div>
            )}
          </div>
          <div className="order-7 md:order-none">{renderIdeaOfWeek()}</div>
        </div>
        <div className="contents md:block md:space-y-4">
        {/* This week */}
        <div className="order-first md:order-none bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0]">
          <div className={`flex flex-wrap items-center justify-between gap-2 ${weekMobileOpen ? 'mb-2' : 'md:mb-2'}`}>
            <button type="button" onClick={() => setWeekMobileOpen(v => !v)} className="md:hidden flex items-center gap-2 whitespace-nowrap text-xs uppercase tracking-[0.2em] font-semibold text-[#7a5c5c]">This week<span className="text-[#b8958a] text-[10px] tracking-normal">{weekMobileOpen ? '▲' : '▼'}</span></button>
            <div className="hidden md:block text-xs uppercase tracking-[0.2em] font-semibold text-[#7a5c5c]">This week</div>
            <div className={weekMobileOpen ? '' : 'hidden md:block'}>{renderCalFilter('week')}</div>
          </div>
          <div className={weekMobileOpen ? '' : 'hidden md:block'}>
          <div className="divide-y divide-[#f5e6e0]">
            {homeWeekDays.map(day => {
              const dayEvents = weekEventsFor(day.key)
              const daySchool = weekFilter === 'school' || weekFilter === 'all' ? schoolFor(day.key) : []
              return (
                <div key={day.key} className="flex items-start gap-3 py-2.5">
                  <div className="w-16 shrink-0 text-sm font-semibold text-[#3d2c2c] pt-0.5">{day.label}</div>
                  <div className="flex-1 flex flex-wrap gap-1.5 min-w-0">
                    {dayEvents.length === 0 && daySchool.length === 0 && <span className="text-xs text-[#d8c2ba] pt-1">nothing planned</span>}
                    {daySchool.map(it => {
                      const ini = kidInitial(it.kid)
                      const k = ini ? homeColor(it.kid || '') : HOME_COLORS.SCHOOL
                      return (
                        <span key={it.id} onClick={() => setSchoolOpenId(schoolOpenId === it.id ? null : it.id)}
                          className={`text-xs px-2.5 py-1 rounded-lg font-medium break-words cursor-pointer border ${it.done ? 'line-through opacity-50' : ''}`}
                          style={{ backgroundColor: k.tint, color: k.main, borderColor: schoolOpenId === it.id ? k.main : 'transparent' }}>
                          {ini && <span className="font-bold">{ini} · </span>}{it.subject}
                        </span>
                      )
                    })}
                    {dayEvents.map(ev => {
                      const c = homeColor(ev.folder)
                      const t = homeEventTime(ev.time)
                      return (
                        <span key={ev.id} onClick={() => ev.id < 0 && editEvent(ev)} className={`text-xs px-2.5 py-1 rounded-lg font-medium break-words ${ev.id < 0 ? 'cursor-pointer' : ''}`} style={{ backgroundColor: c.tint, color: c.main }}>
                          {evLabel(ev)}{t ? ` ${t}` : ''}
                        </span>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
          {(weekFilter === 'school' || weekFilter === 'all') && (() => {
            const it = riverItems.find(i => i.id === schoolOpenId)
            if (!it) return null
            const k = homeColor(it.kid || '')
            const learner = ffData.learners.find(l => l.name.toLowerCase() === (it.kid || '').toLowerCase())
            return (
              <div className="mt-2 rounded-xl border border-[#f5c2dd] bg-[#FFF5FA] p-3">
                <div className="flex items-start gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-[#3d2c2c] break-words">{it.kid && <span style={{ color: k.main }}>{k.label}, </span>}{it.subject}</div>
                    <div className="text-xs text-[#DB2777] mt-0.5">{it.event_date ? riverDayLabel(it.event_date) : ''}</div>
                  </div>
                  <button onClick={() => setSchoolOpenId(null)} className="text-sm text-[#c9aea5] hover:text-[#3d2c2c]">×</button>
                </div>
                {it.summary && <div className="text-sm text-[#7a5c5c] mt-1 break-words">{it.summary}</div>}
                {it.bring && <div className="text-sm text-[#7a5c5c] mt-0.5 break-words">🎒 {it.bring}</div>}
                <div className="flex flex-wrap gap-2 mt-2">
                  <button onClick={() => setRiverDone(it, !it.done)} className="text-xs px-3 py-1.5 rounded-lg bg-[#DB2777] text-white font-medium hover:bg-[#BE185D]">{it.done ? 'Undo' : 'Handled'}</button>
                  {learner && !it.done && <button onClick={() => { setFfForm(prev => ({ ...prev, learner_id: learner.id, test_date: it.event_date || '' })); setFfOpen(true); setFfPosted(''); setTimeout(() => document.getElementById('study-guides')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50) }} className="text-xs px-3 py-1.5 rounded-lg bg-white border border-[#dcd6f5] text-[#6D28D9]">Add study guide</button>}
                  {it.gmail_url && <a href={riverEmailLink(it)} target="_blank" rel="noopener noreferrer" className="text-xs px-3 py-1.5 rounded-lg bg-white border border-[#f0d9d0] text-[#7a5c5c]">Open email</a>}
                  <button onClick={() => { setSchoolOpenId(null); hideRiverItem(it) }} className="text-xs px-3 py-1.5 rounded-lg bg-white border border-[#f0d9d0] text-[#b8958a] hover:text-[#B42318] ml-auto">Delete</button>
                </div>
              </div>
            )
          })()}
          {schoolFormOpen && (() => {
            const f = schoolForm
            const set = (k: string, v: string) => setSchoolForm(prev => ({ ...prev, [k]: v }))
            const inp = 'w-full min-w-0 text-sm border border-[#f5c2dd] rounded-lg px-2.5 py-1.5 bg-white text-[#3d2c2c] outline-none focus:border-[#DB2777]'
            return (
              <div className="mt-2 rounded-xl border border-[#f5c2dd] bg-[#FFF5FA] p-3 space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {['Maverick', 'Cannon', 'Missile', 'Stryker'].map(n => {
                    const c = homeColor(n), on = f.kid === n
                    return <button key={n} onClick={() => set('kid', on ? '' : n)} className="text-xs px-3 py-1 rounded-full border font-medium" style={on ? { backgroundColor: c.main, borderColor: c.main, color: '#fff' } : { borderColor: c.main, color: c.main, backgroundColor: '#fff' }}>{n}</button>
                  })}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input value={f.subject || ''} onChange={e => set('subject', e.target.value)} placeholder="What, like Spelling test" className={`${inp} col-span-2`} />
                  <input type="date" value={f.event_date || ''} onChange={e => set('event_date', e.target.value)} className={inp} />
                  <input value={f.bring || ''} onChange={e => set('bring', e.target.value)} placeholder="Bring or sign" className={inp} />
                  <input value={f.summary || ''} onChange={e => set('summary', e.target.value)} placeholder="Notes, like what to study" className={`${inp} col-span-2`} />
                </div>
                <div className="flex gap-2">
                  <button disabled={schoolSaving} onClick={saveSchool} className="flex-1 text-sm py-2 rounded-xl bg-[#DB2777] text-white font-medium hover:bg-[#BE185D] disabled:opacity-50">{schoolSaving ? 'Saving...' : 'Save'}</button>
                  <button onClick={() => { setSchoolFormOpen(false); setSchoolForm({}) }} className="text-sm px-4 py-2 rounded-xl bg-white border border-[#f0d9d0] text-[#7a5c5c]">Cancel</button>
                </div>
              </div>
            )
          })()}
          <div className="flex flex-wrap gap-1.5 mt-3">
            {['STRYKER', 'MAVERICK', 'CANNON', 'MISSILE', 'FAMILY', 'SCHOOL'].map(k => (
              <span key={k} className="text-[11px] px-2.5 py-0.5 rounded-lg font-medium" style={{ backgroundColor: HOME_COLORS[k].tint, color: HOME_COLORS[k].main }}>{kidInitial(k) && <span className="font-bold">{kidInitial(k)} </span>}{HOME_COLORS[k].label}</span>
            ))}
            {!schoolFormOpen && <button onClick={() => { setSchoolFormOpen(true); setSchoolOpenId(null) }} className="text-[11px] px-2.5 py-0.5 rounded-full bg-white border border-[#DB2777] text-[#DB2777] hover:bg-[#FFF5FA] ml-auto whitespace-nowrap">+ Add school</button>}
          </div>
          </div>
        </div>
        <div className="order-5 md:order-none space-y-4">{renderFromRiver()}{renderReminders()}{renderStudyGuides()}</div>
        </div>
      </div>
    </div>
    )
  }

  // ---------- From River ----------
  const RIVER_ACTIONS: Record<string, { label: string; main: string; tint: string }> = {
    reply:    { label: 'Reply',    main: '#1D4ED8', tint: '#E3EEFF' },
    pay:      { label: 'Pay',      main: '#B42318', tint: '#FDE4E1' },
    sign:     { label: 'Sign',     main: '#7E22CE', tint: '#F0E6FF' },
    schedule: { label: 'Schedule', main: '#0F766E', tint: '#DDF3F0' },
    read:     { label: 'Read',     main: '#A16207', tint: '#FEF6DC' },
    fyi:      { label: 'FYI',      main: '#7a5c5c', tint: '#F5EDEA' },
  }
  // Gmail's /mail/u/<email>/ links error out when that account isn't the browser's active one.
  // ?authuser=<email> switches to it, or asks to sign in, instead.
  const riverEmailLink = (item: RiverItem) => {
    const url = item.gmail_url || ''
    const m = url.match(/^https:\/\/mail\.google\.com\/mail\/u\/([^/#?]+)\/?(#.*)?$/)
    const acct = m ? decodeURIComponent(m[1]) : (item.mailbox || '')
    const hash = m ? (m[2] || '#inbox') : (url.match(/#.*$/)?.[0] || '#inbox')
    if (!acct || !/@/.test(acct)) return url
    return `https://mail.google.com/mail/?authuser=${encodeURIComponent(acct)}${hash}`
  }
  const setRiverDone = async (item: RiverItem, done: boolean) => {
    setRiverItems(prev => prev.map(i => i.id === item.id ? { ...i, done } : i))
    const r = await fetch('/api/river/inbox', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: item.id, done }) })
    if (!r.ok) { setRiverItems(prev => prev.map(i => i.id === item.id ? { ...i, done: !done } : i)); alert('Could not save, please try again.') }
  }
  const finishSorting = async (ids: string[]) => {
    if (!ids.length) return
    const keep = riverItems
    setRiverItems(prev => prev.filter(i => !ids.includes(i.id)))
    setRiverView(null)
    setTimeout(() => document.getElementById('from-river')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0)
    const r = await fetch('/api/river/inbox', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ finish_sorting: ids }) })
    if (!r.ok) { setRiverItems(keep); alert('Could not save, please try again.') }
  }
  const approveSports = async (item: RiverItem) => {
    const p = item.sports || {}
    setSportsSaving(item.id)
    const r = await fetch('/api/sports', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(p.backend_id ? { backend_id: p.backend_id, event: p } : { event: p }) })
    setSportsSaving(null)
    if (!r.ok) { const d = await r.json().catch(() => ({})); alert(`Could not save to the sports app. ${d.error || ''}`); return }
    await setRiverDone(item, true)
    loadSports()
  }
  const skipSports = async (item: RiverItem) => {
    setRiverItems(prev => prev.filter(i => i.id !== item.id))
    const r = await fetch('/api/river/inbox', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: item.id, hidden: true }) })
    if (!r.ok) { setRiverItems(prev => [...prev, item]); alert('Could not save, please try again.') }
  }
  const saveSportsForm = async () => {
    const f = sportsForm
    if (!f.child_name || !f.event_date) { alert('Pick who and a date.'); return }
    setSportsSaving('form')
    const r = await fetch('/api/sports', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ event: { event_type: 'Game', ...f } }) })
    setSportsSaving(null)
    if (!r.ok) { const d = await r.json().catch(() => ({})); alert(`Could not save to the sports app. ${d.error || ''}`); return }
    setSportsForm({}); setSportsFormOpen(false); loadSports()
  }
  // Add to calendar from a Next 2 weeks item. River sends calendar_type (events, school, sports) and kid.
  const riverCalType = (i: RiverItem): 'events' | 'school' | 'sports' => {
    const t = (i.calendar_type || '').toLowerCase()
    return t === 'school' || t === 'sports' ? t : 'events'
  }
  const addRiverToCalendar = async (i: RiverItem) => {
    if (i.calendar_ref || calAdding) return
    const date = i.event_date || i.due_date
    if (!date) { alert('This one has no date yet.'); return }
    const time = /^\d{1,2}:\d{2}$/.test(i.event_time || '') ? (i.event_time as string).padStart(5, '0') : ''
    const kid = (i.kid || '').trim()
    const type = riverCalType(i)
    const notes = [i.location ? `📍 ${i.location}` : '', i.bring ? `🎒 ${i.bring}` : '', i.summary || ''].filter(Boolean).join('\n')
    if (type === 'sports' && !(i.sports?.child_name || kid)) { alert('River did not say which boy this is for, so add it from the sports app.'); return }
    setCalAdding(i.id)
    try {
      let ref = ''
      if (type === 'school') {
        const r = await fetch('/api/river/inbox', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ subject: i.subject, event_date: date, kid, summary: notes, bring: i.bring || '', from_id: i.id }) })
        if (!r.ok) throw new Error()
        ref = 'school:' + ((await r.json()).id || '')
      } else if (type === 'sports') {
        const sp = i.sports || {}
        const ev = { event_type: sp.event_type || 'Other', sport: sp.sport || '', team_name: sp.team_name || '', child_name: (sp.child_name || kid || '').toUpperCase(), event_date: date, event_time: time || null, location: i.location || sp.location || '', game_details: i.summary || '' }
        const r = await fetch('/api/sports', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ event: ev }) })
        if (!r.ok) throw new Error()
        const d = await r.json().catch(() => ({}))
        ref = 'sports:' + (d?.event?.backend_id || d?.backend_id || 'added')
      } else {
        const { data, error } = await supabase.from('posts').insert({
          title: i.subject, content: notes, folder: kid ? kid.toUpperCase() : 'PERSONAL', platform: 'calendar', status: 'published',
          scheduled_for: time ? `${date}T${time}:00` : `${date}T12:00:00`,
        }).select().single()
        if (error || !data) throw new Error()
        setEvents(prev => [...prev, { id: data.id, title: data.title, description: data.content || '', folder: data.folder || 'PERSONAL', date, time: time || undefined, endTime: undefined, created_at: data.created_at }])
        ref = 'event:' + data.id
      }
      setRiverItems(prev => prev.map(x => x.id === i.id ? { ...x, calendar_ref: ref } : x))
      await fetch('/api/river/inbox', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: i.id, calendar_ref: ref }) })
      if (type === 'school') reloadRiver()
      if (type === 'sports') loadSports()
    } catch { alert('Could not add it, please try again.') }
    setCalAdding(null)
  }
  const hideRiverItem = async (item: RiverItem) => {
    if (!confirm('Delete this for good?')) return
    setRiverItems(prev => prev.filter(i => i.id !== item.id))
    const r = await fetch('/api/river/inbox', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: item.id, hidden: true }) })
    if (!r.ok) { setRiverItems(prev => [...prev, item]); alert('Could not delete, please try again.') }
  }
  const riverToMyList = async (item: RiverItem) => {
    const minOrder = myOpen.length ? Math.min(...myOpen.map(i => i.sort_order)) - 1 : 0
    const { data, error } = await supabase.from('my_list').insert({ title: item.subject, due_date: item.due_date, sort_order: minOrder, source: 'river', source_ref: `river:${item.id}`, list_key: 'todo' }).select().single()
    if (error || !data) { alert('Could not add, please try again.'); return }
    setMyList(prev => [...prev, data as MyListItem])
  }
  const riverDayLabel = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' })
  const riverGroupOf = (item: RiverItem): 'urgent' | 'week' | 'anytime' => {
    const p = (item.priority || '').toLowerCase()
    if (p === 'urgent' || p === 'week' || p === 'anytime') return p
    if (item.due_date) {
      const days = (new Date(item.due_date + 'T12:00:00').getTime() - Date.now()) / 86400000
      if (days <= 2) return 'urgent'
      if (days <= 7) return 'week'
    }
    return 'anytime'
  }
  const RIVER_GROUPS = [
    { key: 'urgent',  label: 'Urgent',    main: '#B42318', tint: '#FDE4E1' },
    { key: 'week',    label: 'This week', main: '#C2410C', tint: '#FFEDD5' },
    { key: 'anytime', label: 'Anytime',   main: '#64748B', tint: '#F1F5F9' },
  ] as const
  const setRiverMove = async (item: RiverItem, folder: string) => {
    const target = folder === (item.folder || '') ? null : folder
    setRiverItems(prev => prev.map(i => i.id === item.id ? { ...i, move_to: target } : i))
    const r = await fetch('/api/river/inbox', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: item.id, move_to: target || '' }) })
    if (!r.ok) { setRiverItems(prev => prev.map(i => i.id === item.id ? { ...i, move_to: item.move_to } : i)); alert('Could not save, please try again.') }
  }
  const setRiverUnsub = async (item: RiverItem, on: boolean) => {
    setRiverItems(prev => prev.map(i => i.id === item.id ? { ...i, unsubscribe: on } : i))
    const r = await fetch('/api/river/inbox', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: item.id, unsubscribe: on }) })
    if (!r.ok) { setRiverItems(prev => prev.map(i => i.id === item.id ? { ...i, unsubscribe: !on } : i)); alert('Could not save, please try again.') }
  }
  // Remind me: posts to the River Reminders GroupMe at the time she picks (New York time)
  function nyKey(offsetDays = 0) {
    const d = new Date(Date.now() + offsetDays * 86400000)
    return d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
  }
  function nyHour() { return +new Date().toLocaleString('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }) }
  function remLabel(iso: string) {
    return new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }).replace(' AM', ' am').replace(' PM', ' pm')
  }
  function remLocal(iso: string) {
    const d = new Date(iso)
    const date = d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
    const time = d.toLocaleTimeString('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    return `${date}T${time}`
  }
  function openRemind(item: RiverItem) {
    const d = item.event_date || item.due_date
    const when = [d ? riverDayLabel(d) : '', item.event_time && /^\d{1,2}:\d{2}$/.test(item.event_time) ? shortTime(item.event_time.padStart(5, '0')) + (+item.event_time.split(':')[0] < 12 ? ' am' : ' pm') : ''].filter(Boolean).join(' ')
    setRemForm({ itemId: item.id, text: `${item.subject}${when ? ` (${when})` : ''}`, at: '' })
  }
  async function saveRemind() {
    if (!remForm) return
    if (!remForm.text.trim() || !remForm.at) { alert('Pick a time first.'); return }
    setRemSaving(true)
    const r = await fetch('/api/reminders', { method: remForm.editId ? 'PATCH' : 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(remForm.editId ? { id: remForm.editId, text: remForm.text.trim(), remind_at: remForm.at } : { item_id: remForm.itemId || '', text: remForm.text.trim(), remind_at: remForm.at }) })
    const d = await r.json().catch(() => ({}))
    setRemSaving(false)
    if (!r.ok) { alert('Could not save the reminder, please try again.'); return }
    if (remForm.editId) setReminders(prev => prev.map(x => x.id === remForm.editId ? { ...x, text: remForm.text.trim(), remind_at: d.remind_at || x.remind_at, sent_at: null } : x))
    else setReminders(prev => [...prev, { id: d.id, item_id: remForm.itemId || null, text: remForm.text.trim(), remind_at: d.remind_at, sent_at: null }])
    setRemForm(null)
  }
  async function cancelRemind(id: string) {
    const r = await fetch('/api/reminders', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, cancel: true }) })
    if (r.ok) setReminders(prev => prev.filter(x => x.id !== id)); else alert('Could not cancel, please try again.')
  }
  // Reminders card: every reminder that will go to the River Reminders GroupMe, plus standalone ones
  function renderReminders() {
    const pending = reminders.filter(x => !x.sent_at).sort((a, b) => a.remind_at.localeCompare(b.remind_at))
    const sent = reminders.filter(x => x.sent_at).sort((a, b) => b.remind_at.localeCompare(a.remind_at))
    const f = remForm?.fromList ? remForm : null
    const wd = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })).getDay()
    const toMon = ((8 - wd) % 7) || 7
    const picks: [string, string][] = []
    if (nyHour() < 19) picks.push(['Tonight 7 pm', `${nyKey(0)}T19:00`])
    picks.push(['Tomorrow 9 am', `${nyKey(1)}T09:00`], ['Tomorrow 6:30 am', `${nyKey(1)}T06:30`], ['Monday 10 am', `${nyKey(toMon)}T10:00`])
    const linked = (x: Reminder) => x.item_id ? riverItems.find(i => i.id === x.item_id) : null
    const row = (x: Reminder) => {
      const it = linked(x)
      return (
        <div key={x.id} className="py-2 flex items-start gap-2.5">
          <span className={`mt-0.5 text-sm ${x.sent_at ? 'opacity-50' : ''}`}>{x.sent_at ? '✓' : '⏰'}</span>
          <div className="flex-1 min-w-0">
            <div className={`text-sm break-words ${x.sent_at ? 'line-through text-[#b8958a]' : 'text-[#3d2c2c] font-medium'}`}>{x.text}</div>
            <div className="text-[11px] text-[#7a5c5c]">{x.sent_at ? 'Sent' : 'Will notify you'} {remLabel(x.remind_at)}{it ? ` · from ${it.subject}` : ''}</div>
          </div>
          {!x.sent_at && <button onClick={() => setRemForm({ itemId: x.item_id || '', editId: x.id, text: x.text, at: remLocal(x.remind_at), fromList: true })} className="text-[11px] text-[#6D28D9] hover:underline shrink-0">Edit</button>}
          <button onClick={() => cancelRemind(x.id)} title={x.sent_at ? 'Clear' : 'Delete'} className="text-xs text-[#c9aea5] hover:text-[#B42318] px-1 shrink-0">✕</button>
        </div>
      )
    }
    return (
      <div id="reminders" className="bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0] scroll-mt-4">
        <div className="flex items-baseline justify-between mb-1">
          <div className="text-xs uppercase tracking-[0.2em] font-semibold text-[#6D28D9]">Reminders{pending.length ? ` (${pending.length})` : ''}</div>
          {!f && <button onClick={() => setRemForm({ itemId: '', text: '', at: '', fromList: true })} className="text-[11px] px-2.5 py-0.5 rounded-full bg-white border border-[#d9ccf5] text-[#6D28D9] hover:bg-[#f7f3ff]">+ New reminder</button>}
        </div>
        <div className="text-[11px] text-[#b8958a] mb-1">These come to your River Reminders group in GroupMe.</div>
        {f && (
          <div className="my-2 rounded-xl bg-white border border-[#d9ccf5] p-2.5 space-y-2">
            <input autoFocus value={f.text} onChange={e => setRemForm({ ...f, text: e.target.value })} className="w-full min-w-0 text-sm border border-[#e5dcf7] rounded-lg px-2.5 py-1.5 outline-none focus:border-[#6D28D9]" placeholder="Like, call Mike back" />
            <div className="flex flex-wrap gap-1.5">
              {picks.map(([label, v]) => (
                <button key={label} onClick={() => setRemForm({ ...f, at: v })} className="text-[11px] px-2.5 py-1 rounded-full border"
                  style={f.at === v ? { backgroundColor: '#6D28D9', borderColor: '#6D28D9', color: '#fff' } : { borderColor: '#d9ccf5', color: '#6D28D9', backgroundColor: '#fff' }}>{label}</button>
              ))}
              <input type="datetime-local" value={f.at} onChange={e => setRemForm({ ...f, at: e.target.value })} className="text-[11px] border border-[#d9ccf5] rounded-full px-2 py-0.5 text-[#6D28D9]" />
            </div>
            <div className="flex gap-2">
              <button disabled={remSaving} onClick={saveRemind} className="text-xs px-3 py-1.5 rounded-lg bg-[#6D28D9] text-white font-medium disabled:opacity-50">{remSaving ? 'Saving...' : f.editId ? 'Save changes' : 'Set reminder'}</button>
              <button onClick={() => setRemForm(null)} className="text-xs px-3 py-1.5 rounded-lg bg-white border border-[#f0d9d0] text-[#7a5c5c]">Close</button>
            </div>
          </div>
        )}
        {pending.length === 0 && !f && <p className="text-sm text-[#b8958a] italic py-1">No reminders set.</p>}
        {pending.length > 0 && <div className="divide-y divide-[#f0e8fb]">{pending.map(row)}</div>}
        {sent.length > 0 && (
          <div className="mt-2 rounded-2xl bg-[#faf6f3] border border-[#f0e4de] px-3">
            <button onClick={() => setRemSentOpen(v => !v)} className="text-[11px] font-semibold text-[#7a5c5c] py-2 hover:text-[#3d2c2c]">{remSentOpen ? '▾ Hide' : '▸ Show'} sent ({sent.length})</button>
            {remSentOpen && <div className="divide-y divide-[#f0e4de] pb-1">{sent.map(row)}</div>}
          </div>
        )}
      </div>
    )
  }
  function renderRemind(item: RiverItem) {
    const mine = reminders.filter(x => x.item_id === item.id)
    const open = remForm?.itemId === item.id && !remForm?.fromList
    const ev = item.event_date || item.due_date
    const picks: [string, string][] = []
    if (nyHour() < 19) picks.push(['Tonight 7 pm', `${nyKey(0)}T19:00`])
    picks.push(['Tomorrow 6:30 am', `${nyKey(1)}T06:30`], ['Tomorrow 7 pm', `${nyKey(1)}T19:00`])
    if (ev && ev > nyKey(1)) {
      const nb = new Date(ev + 'T12:00:00'); nb.setDate(nb.getDate() - 1)
      picks.push(['Night before 7 pm', `${nb.toISOString().split('T')[0]}T19:00`], ['Morning of 6:30 am', `${ev}T06:30`])
    }
    return (
      <div className="mt-1.5 space-y-1">
        {mine.map(x => (
          <div key={x.id} className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className={`px-2 py-0.5 rounded-full font-semibold ${x.sent_at ? 'bg-[#F1F5F9] text-[#64748B]' : 'bg-[#EDE9FE] text-[#6D28D9]'}`}>⏰ {x.sent_at ? 'Reminder sent' : 'Reminder set'}, {remLabel(x.remind_at)}</span>
            {!x.sent_at && <button onClick={() => setRemForm({ itemId: item.id, editId: x.id, text: x.text, at: remLocal(x.remind_at) })} className="text-[#7a5c5c] hover:text-[#3d2c2c] underline">Edit</button>}
            <button onClick={() => cancelRemind(x.id)} className="text-[#b8958a] hover:text-[#B42318] underline">{x.sent_at ? 'Clear' : 'Cancel'}</button>
          </div>
        ))}
        {!open && <button onClick={() => openRemind(item)} className="text-[11px] px-2 py-0.5 rounded-full bg-white border border-[#d9ccf5] text-[#6D28D9] hover:bg-[#f7f3ff]">⏰ Remind me</button>}
        {open && remForm && (
          <div className="rounded-xl bg-white border border-[#d9ccf5] p-2.5 space-y-2">
            <input value={remForm.text} onChange={e => setRemForm({ ...remForm, text: e.target.value })} className="w-full min-w-0 text-sm border border-[#e5dcf7] rounded-lg px-2.5 py-1.5 outline-none focus:border-[#6D28D9]" placeholder="What should I remind you?" />
            <div className="flex flex-wrap gap-1.5">
              {picks.map(([label, v]) => (
                <button key={label} onClick={() => setRemForm({ ...remForm, at: v })} className="text-[11px] px-2.5 py-1 rounded-full border"
                  style={remForm.at === v ? { backgroundColor: '#6D28D9', borderColor: '#6D28D9', color: '#fff' } : { borderColor: '#d9ccf5', color: '#6D28D9', backgroundColor: '#fff' }}>{label}</button>
              ))}
              <input type="datetime-local" value={remForm.at} onChange={e => setRemForm({ ...remForm, at: e.target.value })} className="text-[11px] border border-[#d9ccf5] rounded-full px-2 py-0.5 text-[#6D28D9]" />
            </div>
            <div className="flex gap-2">
              <button disabled={remSaving} onClick={saveRemind} className="text-xs px-3 py-1.5 rounded-lg bg-[#6D28D9] text-white font-medium disabled:opacity-50">{remSaving ? 'Saving...' : remForm.editId ? 'Save changes' : 'Set reminder'}</button>
              <button onClick={() => setRemForm(null)} className="text-xs px-3 py-1.5 rounded-lg bg-white border border-[#f0d9d0] text-[#7a5c5c]">Close</button>
            </div>
            <div className="text-[10px] text-[#b8958a]">Sends to your River Reminders group in GroupMe.</div>
          </div>
        )}
      </div>
    )
  }
  const renderRiverRow = (item: RiverItem, dateLabel?: string) => {
    const a = RIVER_ACTIONS[(item.action || 'fyi').toLowerCase()] || RIVER_ACTIONS.fyi
    const onList = myList.some(m => m.source_ref === `river:${item.id}` && !m.done)
    return (
      <div key={item.id} className="py-2.5 flex items-start gap-3">
        <input type="checkbox" checked={false} onChange={() => setRiverDone(item, true)} title="Done" className="w-4 h-4 mt-1 accent-[#e8917a] shrink-0 cursor-pointer" />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {dateLabel && <span className="text-[11px] px-2 py-0.5 rounded-lg font-semibold bg-[#E3EEFF] text-[#1D4ED8]">{dateLabel}</span>}
            {!dateLabel && <span className="text-[11px] px-2 py-0.5 rounded-lg font-semibold" style={{ backgroundColor: a.tint, color: a.main }}>{a.label}</span>}
            {!dateLabel && item.due_date && <span className="text-[11px] px-2 py-0.5 rounded-lg bg-[#fdf0ec] text-[#b42318]">by {riverDayLabel(item.due_date)}</span>}
            <span className="text-sm font-semibold text-[#3d2c2c] break-words">{item.subject}</span>
          </div>
          {item.sender && <div className="text-xs text-[#b8958a] mt-0.5 break-words">{item.sender}</div>}
          {item.summary && <div className="text-sm text-[#7a5c5c] mt-1 break-words">{item.summary}</div>}
          <div className="flex flex-wrap gap-2 mt-1.5">
            {item.gmail_url && <a href={riverEmailLink(item)} target="_blank" rel="noopener noreferrer" className="text-[11px] px-2 py-0.5 rounded-full bg-white border border-[#f0d9d0] text-[#7a5c5c] hover:text-[#3d2c2c]">Open email</a>}
            {onList ? <span className="text-[11px] px-2 py-0.5 text-[#b8958a]">on My List</span>
              : <button onClick={() => riverToMyList(item)} className="text-[11px] px-2 py-0.5 rounded-full bg-white border border-[#f0d9d0] text-[#7a5c5c] hover:text-[#3d2c2c]">→ My List</button>}
          </div>
          {renderRemind(item)}
        </div>
      </div>
    )
  }
  const renderFromRiver = () => {
    const todos = riverItems.filter(i => !i.done && (i.kind || 'todo') === 'todo')
    const doneTodos = riverItems.filter(i => i.done && (i.kind || 'todo') === 'todo')
    const sportsSugs = riverItems.filter(i => !i.done && i.kind === 'sports' && i.sports)
    const todayKey = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
    const dayDiff = (d: string) => Math.round((new Date(d + 'T12:00:00').getTime() - new Date(todayKey + 'T12:00:00').getTime()) / 86400000)
    const evDate = (i: RiverItem) => i.event_date || i.due_date || ''
    const byDate = (a: RiverItem, b: RiverItem) => (evDate(a) || '9999').localeCompare(evDate(b) || '9999') || (a.event_time || '').localeCompare(b.event_time || '')
    const allComing = riverItems.filter(i => i.kind === 'coming_up' && (!evDate(i) || dayDiff(evDate(i)) >= 0)).sort(byDate)
    const soon = allComing.filter(i => evDate(i) && dayDiff(evDate(i)) <= 14)
    const soonActive = soon.filter(i => !i.done).length
    const coming = allComing.filter(i => !i.done && (!evDate(i) || dayDiff(evDate(i)) > 14))
    const SOON_GROUPS = [
      { label: 'Today', test: (n: number) => n === 0 },
      { label: 'Tomorrow', test: (n: number) => n === 1 },
      { label: 'This week', test: (n: number) => n >= 2 && n <= 7 },
      { label: 'Next week', test: (n: number) => n >= 8 && n <= 14 },
    ]
    const fmtTime = (t?: string | null) => {
      if (!t) return ''
      const m = t.match(/^(\d{1,2}):(\d{2})$/)
      if (!m) return t
      const h = +m[1]; return `${h % 12 || 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`
    }
    const soonRow = (i: RiverItem, off: boolean) => {
      const d = evDate(i)
      const when = [d ? riverDayLabel(d) : '', fmtTime(i.event_time)].filter(Boolean).join(', ')
      return (
        <div key={i.id} className="py-2.5 flex items-start gap-3">
          <input type="checkbox" checked={off} onChange={() => setRiverDone(i, !off)} title={off ? 'Put it back' : 'Not going, cross it off'} className="w-4 h-4 mt-1 accent-[#1D4ED8] shrink-0 cursor-pointer" />
          <div className={`flex-1 min-w-0 ${off ? 'opacity-60' : ''}`}>
            <div className="flex flex-wrap items-center gap-1.5">
              {when && <span className="text-[11px] px-2 py-0.5 rounded-lg font-semibold bg-[#E3EEFF] text-[#1D4ED8]">{when}</span>}
              {off
                ? <button onClick={() => setRiverOpenId(riverOpenId === i.id ? null : i.id)} className="text-left text-sm font-semibold break-words line-through text-[#b8958a] hover:text-[#7a5c5c]">{riverOpenId === i.id ? '▾' : '▸'} {i.subject}</button>
                : <span className="text-sm font-semibold break-words text-[#3d2c2c]">{i.subject}</span>}
            </div>
            {(!off || riverOpenId === i.id) && (
              <div className="mt-1 space-y-0.5 text-sm text-[#7a5c5c] break-words">
                {i.location && <div>📍 {i.location}</div>}
                {i.bring && <div>🎒 {i.bring}</div>}
                {i.sign_by && <div className="text-[#B42318]">Sign up or pay by {riverDayLabel(i.sign_by)}</div>}
                {i.summary && <div>{i.summary}</div>}
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {i.gmail_url && <a href={riverEmailLink(i)} target="_blank" rel="noopener noreferrer" className="inline-block text-[11px] px-2 py-0.5 rounded-full bg-white border border-[#f0d9d0] text-[#7a5c5c] hover:text-[#3d2c2c]">Open email</a>}
                  {(() => {
                    const ct = riverCalType(i)
                    const col = ct === 'school' ? '#DB2777' : ct === 'sports' ? '#15803D' : '#A16207'
                    const label = ct === 'school' ? 'School' : ct === 'sports' ? 'Sports' : 'Events'
                    return i.calendar_ref
                      ? <span className="text-[11px] px-2 py-0.5 rounded-full font-semibold text-white" style={{ backgroundColor: col }}>✓ On calendar</span>
                      : <button disabled={calAdding === i.id} onClick={() => addRiverToCalendar(i)} className="text-[11px] px-2 py-0.5 rounded-full bg-white border font-medium disabled:opacity-50" style={{ borderColor: col, color: col }}>{calAdding === i.id ? 'Adding...' : `+ Add to calendar, ${label}`}</button>
                  })()}
                </div>
                {renderRemind(i)}
              </div>
            )}
          </div>
          {off && <button onClick={() => hideRiverItem(i)} title="Delete" className="text-xs text-[#c9aea5] hover:text-[#B42318] px-1 shrink-0">✕</button>}
        </div>
      )
    }
    const offColor = (i: RiverItem) => i.kind === 'school' ? getFolderColor((i.kid || '').toUpperCase())
      : i.kind === 'coming_up' ? '#1D4ED8'
      : (RIVER_GROUPS.find(g => g.key === riverGroupOf(i))?.main || '#64748B')
    const offTag = (i: RiverItem) => i.kind === 'school' ? `${kidInitial(i.kid) ? kidInitial(i.kid) + ' · ' : ''}School`
      : i.kind === 'coming_up' ? 'Event' : 'To-do'
    const crossedOff = riverItems.filter(i => i.done && ['todo', 'coming_up', 'school'].includes(i.kind || 'todo'))
      .sort((a, b) => String((b as any).updated_at || b.created_at || '').localeCompare(String((a as any).updated_at || a.created_at || '')))
    const offRow = (i: RiverItem) => {
      const open = riverOpenId === i.id
      const c = offColor(i)
      const d = evDate(i)
      const when = [d ? riverDayLabel(d) : '', fmtTime(i.event_time)].filter(Boolean).join(', ')
      return (
        <div key={i.id} className="py-2 flex items-start gap-3">
          <input type="checkbox" checked onChange={() => setRiverDone(i, false)} title="Put it back" className="w-4 h-4 mt-0.5 shrink-0 cursor-pointer" style={{ accentColor: c }} />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold text-white" style={{ backgroundColor: c }}>{offTag(i)}</span>
              {when && <span className="text-[11px] text-[#b8958a]">{when}</span>}
              <button onClick={() => setRiverOpenId(open ? null : i.id)} className="text-left text-sm line-through break-words opacity-80 hover:opacity-100" style={{ color: c }}>{open ? '▾' : '▸'} {i.subject}</button>
            </div>
            {open && (
              <div className="mt-1 space-y-0.5 text-sm text-[#7a5c5c] break-words">
                {i.sender && <div className="text-xs text-[#b8958a]">{i.sender}</div>}
                {i.location && <div>📍 {i.location}</div>}
                {i.bring && <div>🎒 {i.bring}</div>}
                {i.summary && <div>{i.summary}</div>}
                {i.gmail_url && <a href={riverEmailLink(i)} target="_blank" rel="noopener noreferrer" className="inline-block mt-1 text-[11px] px-2 py-0.5 rounded-full bg-white border border-[#f0d9d0] text-[#7a5c5c] hover:text-[#3d2c2c]">Open email</a>}
              </div>
            )}
          </div>
          <button onClick={() => hideRiverItem(i)} title="Delete" className="text-xs text-[#c9aea5] hover:text-[#B42318] px-1 shrink-0">✕</button>
        </div>
      )
    }
    const sorted = riverItems.filter(i => i.kind === 'sorted')
      .sort((a, b) => (b.received_at || b.created_at).localeCompare(a.received_at || a.created_at))
    const folders = Array.from(new Set([...riverFolders, ...sorted.map(s => s.folder || '').filter(Boolean)]))
    const pendingMoves = sorted.filter(s => s.move_to).length
    const pendingUnsubs = sorted.filter(s => s.unsubscribe && !s.unsubscribe_applied_at).length
    const btn = (key: 'coming' | 'sorted', label: string, n: number) => (
      <button onClick={() => setRiverView(v => v === key ? null : key)}
        className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${riverView === key ? 'bg-[#3d2c2c] text-white border-[#3d2c2c]' : 'bg-white text-[#7a5c5c] border-[#f0d9d0] hover:text-[#3d2c2c]'}`}>
        {riverView === key ? '▾' : '▸'} {label} ({n})
      </button>
    )
    return (
      <div id="from-river" className="bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0] scroll-mt-4">
        <div className="flex items-baseline justify-between mb-2">
          <div className="text-xs uppercase tracking-[0.2em] font-semibold text-[#7a5c5c]">From River</div>
          <span className="text-xs text-[#b8958a]">{todos.length ? (todos.length === 1 ? '1 email needs you' : `${todos.length} emails need you`) : ''}</span>
        </div>
        {!riverLoaded ? <p className="text-sm text-[#b8958a] italic">Loading...</p>
          : todos.length === 0 ? <p className="text-sm text-[#b8958a] italic">{doneTodos.length ? 'All caught up.' : 'Nothing from River right now.'}</p>
          : RIVER_GROUPS.map(g => {
            const list = todos.filter(i => riverGroupOf(i) === g.key)
            if (!list.length) return null
            return (
              <div key={g.key} className="mt-2 rounded-2xl border-l-4 pl-3 pr-1" style={{ borderLeftColor: g.main, backgroundColor: g.tint + '66' }}>
                <div className="text-[11px] uppercase tracking-[0.15em] font-semibold pt-2" style={{ color: g.main }}>{g.label} ({list.length})</div>
                <div className="divide-y divide-[#f5e6e0]">{list.map(i => renderRiverRow(i))}</div>
              </div>
            )
          })}
        <div className="mt-4 rounded-2xl border-l-4 pl-3 pr-2 pb-2" style={{ borderLeftColor: '#15803D', backgroundColor: '#DFF5E666' }}>
          <div className="flex items-baseline justify-between pt-2">
            <div className="text-[11px] uppercase tracking-[0.15em] font-semibold text-[#15803D]">Sports updates ({sportsSugs.length})</div>
            <button onClick={() => setSportsFormOpen(v => !v)} className="text-[11px] px-2.5 py-0.5 rounded-full bg-white border border-[#b7dfc4] text-[#15803D] hover:bg-[#f3fbf5]">{sportsFormOpen ? 'Close' : '+ Add sports event'}</button>
          </div>
          {sportsChanges.map(c => {
            const canUndo = c.status === 'applied' && Date.now() - new Date(c.created_at).getTime() < 48 * 3600000
            const undone = c.status === 'undone'
            const when = new Date(c.created_at).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: '2-digit' })
            return (
              <div key={c.id} className="py-2 flex items-start gap-2 border-b border-[#d6eedd] last:border-0">
                <span className={`mt-0.5 text-sm ${undone ? 'opacity-50' : ''}`}>{undone ? '↩' : '✓'}</span>
                <div className="flex-1 min-w-0">
                  <div className={`text-sm break-words ${undone ? 'line-through text-[#b8958a]' : 'text-[#3d2c2c] font-medium'}`}>{c.summary}</div>
                  <div className="text-[11px] text-[#7a5c5c]">{undone ? 'Undone, back to how it was' : `River changed this ${when}`}</div>
                </div>
                {canUndo && <button disabled={sportsChangeBusy === c.id} onClick={async () => {
                  setSportsChangeBusy(c.id)
                  const r = await fetch('/api/sports/changes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: c.id }) }).catch(() => null)
                  if (!r || !r.ok) alert('Could not undo that, try again in a minute.')
                  setSportsChangeBusy(''); loadSports()
                }} className="text-[11px] px-2.5 py-1 rounded-full bg-white border border-[#15803D] text-[#15803D] font-medium shrink-0 disabled:opacity-50">{sportsChangeBusy === c.id ? 'Undoing...' : 'Tap to undo'}</button>}
                {!canUndo && <button onClick={async () => { setSportsChanges(prev => prev.filter(x => x.id !== c.id)); await fetch(`/api/sports/changes?id=${c.id}`, { method: 'DELETE' }).catch(() => {}) }} title="Clear" className="text-xs text-[#c9aea5] hover:text-[#B42318] px-1 shrink-0">✕</button>}
              </div>
            )
          })}
          {sportsSugs.length === 0 && sportsChanges.length === 0 && !sportsFormOpen && <p className="text-sm text-[#b8958a] italic py-1.5">No sports changes from River right now.</p>}
          {sportsSugs.map(i => {
            const p = i.sports || {}
            const existing = p.backend_id ? sportsEvents.find(e => e.backend_id === p.backend_id) : null
            const changes = existing ? [['event_date', 'Date'], ['event_time', 'Time'], ...SPORTS_LABELS].filter(([k]) => p[k] !== undefined && String(p[k] || '') !== String((existing as any)[k] || '')) : []
            const dupe = !p.backend_id && sportsEvents.some(e => (e.child_name || '').toLowerCase() === (p.child_name || '').toLowerCase() && e.event_date === p.event_date && (e.event_time || '') === (p.event_time || ''))
            const fmt = (k: string, v?: string | null) => !v ? 'blank' : k === 'event_time' ? sportsTime(v) : k === 'event_date' ? riverDayLabel(v) : v
            return (
              <div key={i.id} className="mt-2 rounded-xl bg-white/80 border border-[#d6eedd] p-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold" style={{ backgroundColor: p.backend_id ? '#FFEDD5' : '#DFF5E6', color: p.backend_id ? '#C2410C' : '#15803D' }}>{p.backend_id ? 'Change' : 'New'}</span>
                  {p.event_date && <span className="text-[11px] px-2 py-0.5 rounded-lg font-semibold bg-[#DFF5E6] text-[#15803D]">{riverDayLabel(p.event_date)}{p.event_time ? `, ${sportsTime(p.event_time)}` : ''}</span>}
                  <span className="text-sm font-semibold break-words" style={{ color: getFolderColor(p.child_name || existing?.child_name || '') }}>{sportsTitle({ ...(existing || {}), ...p })}</span>
                </div>
                {i.summary && <div className="text-sm text-[#7a5c5c] mt-1 break-words">{i.summary}</div>}
                <div className="mt-1 space-y-0.5 text-sm break-words">
                  {existing
                    ? changes.map(([k, label]) => <div key={k}><span className="text-[#b8958a]">{label}: </span><span className="line-through text-[#b8958a]">{fmt(k, (existing as any)[k])}</span><span className="text-[#3d2c2c]"> → {fmt(k, p[k])}</span></div>)
                    : SPORTS_LABELS.map(([k, label]) => p[k] ? <div key={k}><span className="text-[#b8958a]">{label}: </span><span className="text-[#3d2c2c]">{p[k]}</span></div> : null)}
                  {p.backend_id && !existing && <div className="text-[#B42318] text-xs">I can't find this event in your sports app anymore.</div>}
                  {dupe && <div className="text-[#C2410C] text-xs">Looks like this might already be in your sports app.</div>}
                </div>
                <div className="flex flex-wrap gap-2 mt-2">
                  <button disabled={sportsSaving === i.id || (!!p.backend_id && !existing)} onClick={() => approveSports(i)} className="text-xs px-3 py-1.5 rounded-lg bg-[#15803D] text-white font-medium hover:bg-[#166534] disabled:opacity-50">{sportsSaving === i.id ? 'Saving...' : p.backend_id ? 'Update sports app' : 'Add to sports app'}</button>
                  <button onClick={() => skipSports(i)} className="text-xs px-3 py-1.5 rounded-lg bg-white border border-[#f0d9d0] text-[#7a5c5c] hover:text-[#3d2c2c]">Skip</button>
                  {i.gmail_url && <a href={riverEmailLink(i)} target="_blank" rel="noopener noreferrer" className="text-xs px-3 py-1.5 rounded-lg bg-white border border-[#f0d9d0] text-[#7a5c5c] hover:text-[#3d2c2c]">Open email</a>}
                </div>
              </div>
            )
          })}
          {sportsFormOpen && (() => {
            const f = sportsForm
            const set = (k: string, v: string) => setSportsForm(prev => ({ ...prev, [k]: v }))
            const inp = 'w-full min-w-0 text-sm border border-[#d6eedd] rounded-lg px-2.5 py-1.5 bg-white text-[#3d2c2c] outline-none focus:border-[#15803D]'
            return (
              <div className="mt-2 rounded-xl bg-white/80 border border-[#d6eedd] p-3 space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {[['STRYKER', 'Stryker'], ['MAVERICK', 'Maverick'], ['Cannon', 'Cannon'], ['MISSILE', 'Missile']].map(([v, label]) => (
                    <button key={v} onClick={() => set('child_name', v)} className="text-xs px-3 py-1 rounded-full border font-medium"
                      style={f.child_name === v ? { backgroundColor: getFolderColor(v), borderColor: getFolderColor(v), color: '#fff' } : { borderColor: getFolderColor(v), color: getFolderColor(v), backgroundColor: '#fff' }}>{label}</button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select value={f.event_type || 'Game'} onChange={e => set('event_type', e.target.value)} className={inp}>
                    {['Game', 'Practice', 'Tournament', 'Other'].map(t => <option key={t}>{t}</option>)}
                  </select>
                  <input list="sl-sports-list" value={f.sport || ''} onChange={e => set('sport', e.target.value)} placeholder="Sport" className={inp} />
                  <datalist id="sl-sports-list"><option value="Baseball" /><option value="Basketball" /><option value="Soccer" /></datalist>
                  <input type="date" value={f.event_date || ''} onChange={e => set('event_date', e.target.value)} className={inp} />
                  <input type="time" value={f.event_time || ''} onChange={e => set('event_time', e.target.value)} className={inp} />
                  <input value={f.team_name || ''} onChange={e => set('team_name', e.target.value)} placeholder="Team" className={inp} />
                  <input value={f.time_to_arrive || ''} onChange={e => set('time_to_arrive', e.target.value)} placeholder="Arrive by" className={inp} />
                  <input value={f.location || ''} onChange={e => set('location', e.target.value)} placeholder="Where" className={`${inp} col-span-2`} />
                  <input value={f.field_court || ''} onChange={e => set('field_court', e.target.value)} placeholder="Field or court" className={inp} />
                  <input value={f.uniform || ''} onChange={e => set('uniform', e.target.value)} placeholder="Uniform" className={inp} />
                  <input value={f.game_details || ''} onChange={e => set('game_details', e.target.value)} placeholder="Notes" className={`${inp} col-span-2`} />
                </div>
                <button disabled={sportsSaving === 'form'} onClick={saveSportsForm} className="w-full text-sm py-2 rounded-xl bg-[#15803D] text-white font-medium hover:bg-[#166534] disabled:opacity-50">{sportsSaving === 'form' ? 'Saving...' : 'Save to sports app'}</button>
              </div>
            )
          })()}
        </div>
        <div className="mt-4 rounded-2xl border-l-4 pl-3 pr-1 pb-1" style={{ borderLeftColor: '#1D4ED8', backgroundColor: '#E3EEFF66' }}>
          <div className="flex items-baseline justify-between pt-2 pr-2">
            <div className="text-[11px] uppercase tracking-[0.15em] font-semibold text-[#1D4ED8]">Next 2 weeks ({soonActive})</div>
            <span className="text-[10px] text-[#b8958a]">tick if you're not going</span>
          </div>
          {soon.length === 0 ? <p className="text-sm text-[#b8958a] italic py-2">Nothing on the calendar from email yet.</p>
            : SOON_GROUPS.map(g => {
              const list = soon.filter(i => !i.done && g.test(dayDiff(evDate(i))))
              if (!list.length) return null
              return (
                <div key={g.label} className="mt-1">
                  <div className="text-[11px] font-semibold text-[#7a5c5c] pt-1">{g.label}</div>
                  <div className="divide-y divide-[#f5e6e0]">{list.map(i => soonRow(i, false))}</div>
                </div>
              )
            })}
        </div>
        {crossedOff.length > 0 && (
          <div className="mt-3 rounded-2xl bg-[#faf6f3] border border-[#f0e4de] px-3">
            <button onClick={() => setRiverOffOpen(v => !v)} className="text-[11px] font-semibold text-[#7a5c5c] py-2 hover:text-[#3d2c2c]">{riverOffOpen ? '▾ Hide' : '▸ Show'} crossed off ({crossedOff.length})</button>
            {riverOffOpen && <div className="divide-y divide-[#f0e4de] pb-1">{crossedOff.map(i => offRow(i))}</div>}
          </div>
        )}
        <div className="flex flex-wrap gap-2 mt-3">
          {btn('coming', 'Later', coming.length)}
          {btn('sorted', 'Sorted', sorted.length)}
        </div>
        {riverView === 'coming' && (
          <div className="mt-3 rounded-2xl border-l-4 pl-3 pr-1" style={{ borderLeftColor: '#1D4ED8', backgroundColor: '#E3EEFF66' }}>
            {coming.length === 0 ? <p className="text-sm text-[#b8958a] italic py-3">Nothing further out yet.</p>
              : <div className="divide-y divide-[#f5e6e0]">{coming.map(i => soonRow(i, false))}</div>}
            {coming.length > 3 && <button onClick={() => setRiverView(null)} className="my-2 w-full text-xs py-2 rounded-xl bg-white border border-[#f0d9d0] text-[#7a5c5c] hover:text-[#3d2c2c]">▴ Close Later</button>}
          </div>
        )}
        {riverView === 'sorted' && (
          <div className="mt-3">
            <p className="text-xs text-[#b8958a] mb-2">Emails River filed for you. Pick a different folder if one is wrong, or tap 👎 to unsubscribe. When you're done, tap Finished sorting at the bottom and they'll clear.</p>
            {sorted.length === 0 ? <p className="text-sm text-[#b8958a] italic">All sorted, nothing new to check.</p> : (
              <div className="divide-y divide-[#f5e6e0]">
                {sorted.map(i => (
                  <div key={i.id} className="py-2 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm text-[#3d2c2c] break-words">
                        {i.gmail_url ? <a href={riverEmailLink(i)} target="_blank" rel="noopener noreferrer" className="hover:text-[#e8917a]">{i.subject}</a> : i.subject}
                      </div>
                      <div className="text-xs text-[#b8958a] break-words">{[i.sender, i.received_at ? new Date(i.received_at).toLocaleDateString('en-US', { month: 'numeric', day: 'numeric' }) : ''].filter(Boolean).join(', ')}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <select value={i.move_to || i.folder || ''} onChange={e => setRiverMove(i, e.target.value)}
                        className={`text-xs rounded-lg px-2 py-1 border outline-none ${i.move_to ? 'border-[#e8917a] bg-[#fdf0ec] text-[#3d2c2c]' : 'border-[#f0d9d0] bg-white text-[#7a5c5c]'}`}>
                        {!i.folder && <option value="">No folder</option>}
                        {folders.map(f => <option key={f} value={f}>{f}</option>)}
                      </select>
                      {i.move_to && <span className="text-[10px] text-[#c2410c]">moves tonight</span>}
                      {i.unsubscribe_applied_at
                        ? <span className="text-[10px] text-[#15803D] whitespace-nowrap">unsubscribed</span>
                        : <button onClick={() => setRiverUnsub(i, !i.unsubscribe)} title={i.unsubscribe ? 'Keep getting these' : 'Unsubscribe from these'}
                            className={`text-sm leading-none px-2 py-1 rounded-lg border transition-colors ${i.unsubscribe ? 'bg-[#FDE4E1] border-[#B42318]' : 'bg-white border-[#f0d9d0] opacity-60 hover:opacity-100'}`}>👎</button>}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {pendingMoves > 0 && <p className="text-xs text-[#c2410c] mt-2">{pendingMoves === 1 ? '1 folder change' : `${pendingMoves} folder changes`} waiting for River.</p>}
            {pendingUnsubs > 0 && <p className="text-xs text-[#B42318] mt-1">{pendingUnsubs === 1 ? '1 unsubscribe' : `${pendingUnsubs} unsubscribes`} waiting for River. Tap 👎 again to undo before tonight.</p>}
            {sorted.length > 0 && (
              <button onClick={() => finishSorting(sorted.map(x => x.id))} className="mt-3 w-full text-sm py-2.5 rounded-xl bg-[#e8917a] text-white font-medium hover:bg-[#d4745d]">✓ Finished sorting, clear these {sorted.length}</button>
            )}
            <button onClick={() => { setRiverView(null); setTimeout(() => document.getElementById('from-river')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0) }} className="mt-2 w-full text-xs py-2 rounded-xl bg-white border border-[#f0d9d0] text-[#7a5c5c] hover:text-[#3d2c2c]">▴ Close Sorted</button>
          </div>
        )}
      </div>
    )
  }

  // ---------- Idea of the week ----------
  const nyDateKey = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
  const IOW_CATS = ['new', 'life', 'business', 'boys', 'family', 'movies', 'vacations']
  const getIdeaOfWeek = () => {
    const today = nyDateKey(new Date())
    const pool = IOW_CATS.flatMap(cat => (ideaCardsByCat[cat] || []).map(card => ({ card, cat, ref: `${card.tab}:${card.id}` })))
      .filter(x => !myList.some(i => i.source_ref === x.ref))
      .filter(x => !(ideaSnooze[x.ref] && ideaSnooze[x.ref] > today))
      .sort((a, b) => a.ref.localeCompare(b.ref))
    if (!pool.length) return null
    const week = Math.floor((Date.now() / 86400000 + 3) / 7)
    return pool[(week * 7919) % pool.length]
  }
  const snoozeIdea = async (ref: string, until: string, reason: string) => {
    setIdeaSnooze(prev => ({ ...prev, [ref]: until }))
    setIowLaterOpen(false)
    const { error } = await supabase.from('idea_snooze').upsert({ ref, until, reason })
    if (error) alert('Could not save, please try again.')
  }
  const nextMonday = () => {
    const d = new Date(); const day = d.getDay(); d.setDate(d.getDate() + ((8 - day) % 7 || 7)); return nyDateKey(d)
  }
  const renderIdeaOfWeek = () => {
    const pick = getIdeaOfWeek()
    const cat = pick ? IDEA_CATS.find(c => c.key === pick.cat) : null
    const steps = pick ? ideaSteps(pick.card) : []
    return (
      <div className="bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0]">
        <div className="flex items-baseline justify-between mb-3">
          <div className="text-xs uppercase tracking-[0.2em] font-semibold text-[#7a5c5c]">Idea of the week</div>
          {cat && <span className="text-[11px] px-2.5 py-0.5 rounded-lg font-medium" style={{ backgroundColor: cat.tint, color: cat.main }}>{cat.label}</span>}
        </div>
        {!pick || !cat ? (
          <p className="text-sm text-[#b8958a] italic">No ideas waiting right now.</p>
        ) : (
          <>
            <div className="text-[15px] font-semibold text-[#3d2c2c] break-words">{pick.card.title}</div>
            {(pick.card.notes || steps.length > 0) && (
              <button onClick={() => setIowOpen(v => !v)} className="mt-1.5 text-xs text-[#b8958a] hover:text-[#3d2c2c]">
                {iowOpen ? '▾' : '▸'} What's involved{steps.length ? `, ${steps.filter(s => !s.completed).length} of ${steps.length} steps left` : ''}
              </button>
            )}
            {iowOpen && pick.card.notes && <div className="text-sm text-[#7a5c5c] mt-1.5 break-words whitespace-pre-wrap">{pick.card.notes}</div>}
            {iowOpen && steps.length > 0 && (
              <div className="mt-2">
                <div className="space-y-1.5">
                  {(iowShowAll ? steps : steps.slice(0, 5)).map(st => (
                    <label key={st.id} className="flex items-start gap-2 cursor-pointer">
                      <input type="checkbox" checked={st.completed} onChange={() => toggleIdeaStep(pick.card, st)} className="w-4 h-4 mt-0.5 accent-[#e8917a] shrink-0" />
                      <span className={`text-sm break-words ${st.completed ? 'line-through text-[#c9aea5]' : 'text-[#3d2c2c]'}`}>{st.label}</span>
                    </label>
                  ))}
                </div>
                {steps.length > 5 && (
                  <button onClick={() => setIowShowAll(v => !v)} className="mt-1.5 text-xs text-[#b8958a] hover:text-[#3d2c2c]">
                    {iowShowAll ? 'Show less' : `Show ${steps.length - 5} more`}
                  </button>
                )}
              </div>
            )}
            {!pick.card.notes && steps.length === 0 && <div className="text-sm text-[#b8958a] mt-1.5 italic">No notes or steps yet.</div>}
            {iowOpen && <button onClick={() => { setActiveTab('ideas'); setIdeasOpenCat(pick.cat) }} className="mt-2 block text-xs text-[#b8958a] hover:text-[#e8917a]">Open on Life page →</button>}
            <div className="flex flex-wrap gap-2 mt-3">
              <button onClick={() => ideaToMyList(pick.card.key, pick.card.title, pick.ref)} title="Add this to My List" className="px-4 py-1.5 rounded-xl bg-[#e8917a] text-white text-sm font-medium hover:bg-[#d4745d]">Do it</button>
              <button onClick={() => setIowLaterOpen(v => !v)} className="px-4 py-1.5 rounded-xl bg-white border border-[#f0d9d0] text-sm text-[#7a5c5c] hover:text-[#3d2c2c]">Later</button>
              <button onClick={() => snoozeIdea(pick.ref, nextMonday(), 'skip')} className="px-4 py-1.5 rounded-xl bg-white border border-[#f0d9d0] text-sm text-[#7a5c5c] hover:text-[#3d2c2c]">Skip</button>
            </div>
            {iowLaterOpen && (
              <div className="flex items-center gap-2 mt-3">
                <span className="text-xs text-[#7a5c5c]">Bring it back on</span>
                <input type="date" min={nyDateKey(new Date())} onChange={e => { if (e.target.value) snoozeIdea(pick.ref, e.target.value, 'later') }}
                  className="text-sm border border-[#f0d9d0] rounded-lg px-2 py-1 bg-white text-[#3d2c2c] outline-none" />
              </div>
            )}
          </>
        )}
      </div>
    )
  }

  // ---------- Ideas tab ----------
  type IdeaCard = { key: string; id: any; tab: 'life-admin' | 'parking-lot' | 'library'; title: string; notes: string | null; sort: number; group?: string }
  const IDEA_CATS: { key: string; label: string; main: string; tint: string }[] = [
    { key: 'new',       label: 'New ideas',  main: '#c2410c', tint: '#fdf0ec' },
    { key: 'life',      label: 'Life Improvement', main: '#A16207', tint: '#FEF6DC' },
    { key: 'business',  label: 'Business',   main: '#C2410C', tint: '#FFEDD5' },
    { key: 'boys',      label: 'Boys',       main: '#4D7C0F', tint: '#EEF7E0' },
    { key: 'family',    label: 'Family Fun', main: '#0F766E', tint: '#DDF3F0' },
    { key: 'movies',    label: 'Movies and Shows', main: '#1D4ED8', tint: '#E3EEFF' },
    { key: 'vacations', label: 'Vacations',  main: '#BE185D', tint: '#FCE7F3' },
    { key: 'medical',   label: 'Medical',    main: '#475569', tint: '#F1F5F9' },
    { key: 'library',   label: 'Library',    main: '#7E22CE', tint: '#F0E6FF' },
  ]
  const ideaCardsByCat = (() => {
    const out: Record<string, IdeaCard[]> = { new: [], life: [], business: [], boys: [], family: [], movies: [], vacations: [], medical: [], library: [] }
    const boyRe = /STRYKER|MAVERICK|CANNON|MISSILE/i
    lifeAdminCards.forEach(c => {
      if (c.column_key !== 'life-improvement' && c.column_key !== 'ideas-business') return
      const cat = (c.category === 'boys' || c.category === 'life') && c.column_key === 'life-improvement' ? c.category : c.column_key === 'ideas-business' ? 'business' : (boyRe.test(c.title) ? 'boys' : 'life')
      out[cat].push({ key: `la-${c.id}`, id: c.id, tab: 'life-admin', title: c.title, notes: c.notes, sort: c.sort_order })
    })
    parkingLotDBCards.forEach(c => {
      const cat = c.bucket === 'Vacations' ? 'vacations' : c.bucket === 'Medical' ? 'medical' : c.bucket === 'Unsorted' ? 'new' : (c.bucket === 'Movies' || c.bucket === 'Shows') ? 'movies' : 'family'
      out[cat].push({ key: `pl-${c.id}`, id: c.id, tab: 'parking-lot', title: c.title, notes: c.notes || c.description, sort: c.sort_order })
    })
    const LIB_ORDER = ['Life', 'Boys', 'SteeleBroz', 'Medical', 'Star']
    libraryCards.forEach(c => out.library.push({ key: `lib-${c.id}`, id: c.id, tab: 'library', title: c.title, notes: c.body, sort: c.sort_order, group: c.category }))
    Object.values(out).forEach(arr => arr.sort((a, b) => a.sort - b.sort))
    const gi = (g?: string) => { const i = LIB_ORDER.indexOf(g || ''); return i < 0 ? 99 : i }
    out.library.sort((a, b) => gi(a.group) - gi(b.group) || a.sort - b.sort)
    return out
  })()
  const addIdeaQuick = async () => {
    const title = ideasNew.trim(); if (!title) return
    setIdeasNew('')
    const existing = parkingLotDBCards.filter(c => c.bucket === 'Unsorted')
    const { data, error } = await supabase.from('parking_lot_cards').insert({ title, description: null, bucket: 'Unsorted', tag: 'New Idea', sort_order: existing.length }).select().single()
    if (error || !data) { alert('Could not save, please try again.'); setIdeasNew(title); return }
    setParkingLotDBCards(prev => [data, ...prev])
    setIdeasOpenCat('new')
  }
  const ideaToMyList = async (key: string, title: string, sourceRef: string) => {
    const minOrder = myOpen.length ? Math.min(...myOpen.map(i => i.sort_order)) - 1 : 0
    const { data, error } = await supabase.from('my_list').insert({ title, sort_order: minOrder, source: 'idea', source_ref: sourceRef, list_key: 'todo' }).select().single()
    if (error || !data) { alert('Could not add, please try again.'); return }
    setMyList(prev => [...prev, data as MyListItem])
    setIdeasAdded(prev => [...prev, key])
  }

  const addIdeaCardInCat = async (cat: string) => {
    const title = ideasNewCard.trim(); if (!title) return
    setIdeasNewCard('')
    const list = ideaCardsByCat[cat] || []
    const sort = list.length ? Math.min(...list.map(c => c.sort)) - 1 : 0
    if (cat === 'life' || cat === 'business' || cat === 'boys') {
      const { data, error } = await supabase.from('life_admin_cards').insert({
        title, notes: null, column_key: cat === 'business' ? 'ideas-business' : 'life-improvement', category: cat === 'business' ? null : cat,
        sort_order: sort, completed: false, tab_source: 'life-admin'
      }).select().single()
      if (error || !data) { alert('Could not save, please try again.'); setIdeasNewCard(title); return }
      setLifeAdminCards(prev => [...prev, data])
    } else if (cat === 'library') {
      const existing = libraryCards.filter(c => c.category === 'Life')
      const { data, error } = await supabase.from('library_cards').insert({ category: 'Life', title, body: null, sort_order: existing.length }).select().single()
      if (error || !data) { alert('Could not save, please try again.'); setIdeasNewCard(title); return }
      setLibraryCards(prev => [...prev, data])
    } else {
      const bucket = cat === 'vacations' ? 'Vacations' : cat === 'medical' ? 'Medical' : cat === 'new' ? 'Unsorted' : cat === 'movies' ? 'Movies' : 'Family Fun Ideas'
      const { data, error } = await supabase.from('parking_lot_cards').insert({ title, description: null, bucket, tag: 'New Idea', sort_order: sort }).select().single()
      if (error || !data) { alert('Could not save, please try again.'); setIdeasNewCard(title); return }
      setParkingLotDBCards(prev => [data, ...prev])
    }
  }
  const moveIdeaCard = async (cat: string, key: string, dir: -1 | 1) => {
    const me = (ideaCardsByCat[cat] || []).find(c => c.key === key)
    const list = [...(ideaCardsByCat[cat] || [])].filter(c => c.tab !== 'library' || c.group === me?.group)
    const i = list.findIndex(c => c.key === key); const j = i + dir
    if (i < 0 || j < 0 || j >= list.length) return
    const reordered = [...list]; ;[reordered[i], reordered[j]] = [reordered[j], reordered[i]]
    await applyIdeaOrder(list, reordered)
  }
  const dropIdeaCard = async (cat: string, targetKey: string) => {
    if (!ideaDragKey || ideaDragKey === targetKey) return
    const all = ideaCardsByCat[cat] || []
    const me = all.find(c => c.key === ideaDragKey); const target = all.find(c => c.key === targetKey)
    if (!me || !target) return
    if (me.tab === 'library' && me.group !== target.group) return
    const list = all.filter(c => c.tab !== 'library' || c.group === me.group)
    const from = list.findIndex(c => c.key === me.key); const to = list.findIndex(c => c.key === targetKey)
    const reordered = [...list]; const [m] = reordered.splice(from, 1); reordered.splice(to, 0, m)
    await applyIdeaOrder(list, reordered)
  }
  const applyIdeaOrder = async (original: IdeaCard[], list: IdeaCard[]) => {
    const sorts = original.map(c => c.sort).sort((a, b) => a - b)
    const unique = new Set(sorts).size === sorts.length
    const base = sorts[0]
    const updates = list.map((c, idx) => ({ c, sort: unique ? sorts[idx] : base + idx }))
    const la = updates.filter(u => u.c.tab === 'life-admin'), pl = updates.filter(u => u.c.tab === 'parking-lot'), lb = updates.filter(u => u.c.tab === 'library')
    setLibraryCards(prev => prev.map(x => { const u = lb.find(u => u.c.id === x.id); return u ? { ...x, sort_order: u.sort } : x }))
    setLifeAdminCards(prev => prev.map(x => { const u = la.find(u => u.c.id === x.id); return u ? { ...x, sort_order: u.sort } : x }))
    setParkingLotDBCards(prev => prev.map(x => { const u = pl.find(u => u.c.id === x.id); return u ? { ...x, sort_order: u.sort } : x }))
    await Promise.all([
      ...la.map(u => supabase.from('life_admin_cards').update({ sort_order: u.sort }).eq('id', u.c.id)),
      ...pl.map(u => supabase.from('parking_lot_cards').update({ sort_order: u.sort }).eq('id', u.c.id)),
      ...lb.map(u => supabase.from('library_cards').update({ sort_order: u.sort }).eq('id', u.c.id)),
    ])
  }
  const ideaSteps = (card: IdeaCard): { id: string; label: string; completed: boolean; sort_order: number }[] =>
    (card.tab === 'library' ? libChecklist.filter(i => i.card_id === card.id) : cardItems.filter(i => i.card_id === card.id && i.card_tab === card.tab)).slice().sort((a, b) => a.sort_order - b.sort_order)
  const toggleIdeaStep = async (card: IdeaCard, step: { id: string; completed: boolean }) => {
    if (card.tab !== 'library') { const ci = cardItems.find(i => i.id === step.id); if (ci) toggleCardItem(ci); return }
    setLibChecklist(prev => prev.map(i => i.id === step.id ? { ...i, completed: !step.completed } : i))
    await supabase.from('library_checklist').update({ completed: !step.completed }).eq('id', step.id)
  }
  const dropIdeaStep = (card: IdeaCard, targetId: string) => {
    if (card.tab === 'library') reorderLibItemsByDrag(libChecklist.filter(i => i.card_id === card.id).sort((a, b) => a.sort_order - b.sort_order), targetId)
    else reorderCardItemsByDrag(cardItems.filter(i => i.card_id === card.id && i.card_tab === card.tab).sort((a, b) => a.sort_order - b.sort_order), targetId)
  }
  const ideaFileUrl = (path: string) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/library-files/${path}`
  const addIdeaStep = async (card: IdeaCard) => {
    const label = ideasStepText.trim(); if (!label) return
    setIdeasStepText('')
    if (card.tab === 'library') {
      const existingL = libChecklist.filter(i => i.card_id === card.id)
      const { data, error } = await supabase.from('library_checklist').insert({ card_id: card.id, label, completed: false, sort_order: existingL.length }).select().single()
      if (error || !data) { alert('Could not save, please try again.'); setIdeasStepText(label); return }
      setLibChecklist(prev => [...prev, data]); return
    }
    const existing = cardItems.filter(i => i.card_id === card.id && i.card_tab === card.tab)
    const { data, error } = await supabase.from('card_items').insert({ card_id: card.id, card_tab: card.tab, label, completed: false, sort_order: existing.length }).select().single()
    if (error || !data) { alert('Could not save, please try again.'); setIdeasStepText(label); return }
    setCardItems(prev => [...prev, data])
  }
  const moveIdeaStep = async (card: IdeaCard, itemId: string, dir: -1 | 1) => {
    const open = ideaSteps(card)
    const i = open.findIndex(x => x.id === itemId); const j = i + dir
    if (i < 0 || j < 0 || j >= open.length) return
    // skip over done steps so arrows move between visible steps
    let k = j; while (k >= 0 && k < open.length && open[k].completed) k += dir
    if (k < 0 || k >= open.length) return
    const arr = [...open]; const [m] = arr.splice(i, 1); arr.splice(k, 0, m)
    const withOrder = arr.map((x, idx) => ({ id: x.id, sort_order: idx }))
    if (card.tab === 'library') {
      setLibChecklist(prev => prev.map(x => { const w = withOrder.find(w => w.id === x.id); return w ? { ...x, sort_order: w.sort_order } : x }))
      await Promise.all(withOrder.map(x => supabase.from('library_checklist').update({ sort_order: x.sort_order }).eq('id', x.id)))
      return
    }
    setCardItems(prev => prev.map(x => { const w = withOrder.find(w => w.id === x.id); return w ? { ...x, sort_order: w.sort_order } : x }))
    await Promise.all(withOrder.map(x => supabase.from('card_items').update({ sort_order: x.sort_order }).eq('id', x.id)))
  }

  const saveIdeaCardText = async (card: IdeaCard, patch: { title?: string; notes?: string | null }) => {
    if (card.tab === 'life-admin') {
      setLifeAdminCards(prev => prev.map(c => c.id === card.id ? { ...c, ...patch } : c))
      await supabase.from('life_admin_cards').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', card.id)
    } else if (card.tab === 'parking-lot') {
      const p2: any = { ...patch }; if ('notes' in patch) p2.description = patch.notes
      setParkingLotDBCards(prev => prev.map(c => c.id === card.id ? { ...c, ...p2 } : c))
      await supabase.from('parking_lot_cards').update(p2).eq('id', card.id)
    } else {
      const p3: any = {}; if (patch.title !== undefined) p3.title = patch.title; if ('notes' in patch) p3.body = patch.notes
      setLibraryCards(prev => prev.map(c => c.id === card.id ? { ...c, ...p3 } : c))
      await supabase.from('library_cards').update({ ...p3, updated_at: new Date().toISOString() }).eq('id', card.id)
    }
  }
  const deleteIdeaCard = async (card: IdeaCard) => {
    if (!confirm(`Delete "${card.title}" and its checklist? This can't be undone from here.`)) return
    if (card.tab === 'life-admin') { setLifeAdminCards(prev => prev.filter(c => c.id !== card.id)); await supabase.from('life_admin_cards').delete().eq('id', card.id) }
    else if (card.tab === 'parking-lot') { setParkingLotDBCards(prev => prev.filter(c => c.id !== card.id)); await supabase.from('parking_lot_cards').delete().eq('id', card.id) }
    else {
      // keep the stored files themselves, only remove the card and its rows
      setLibChecklist(prev => prev.filter(i => i.card_id !== card.id))
      setLibraryFiles(prev => prev.filter(f => f.card_id !== card.id))
      setLibraryCards(prev => prev.filter(c => c.id !== card.id))
      await supabase.from('library_checklist').delete().eq('card_id', card.id)
      await supabase.from('library_files').delete().eq('card_id', card.id)
      await supabase.from('library_cards').delete().eq('id', card.id)
    }
  }
  const saveIdeaStepLabel = async (card: IdeaCard, id: string, label: string) => {
    if (card.tab === 'library') {
      setLibChecklist(prev => prev.map(i => i.id === id ? { ...i, label } : i))
      await supabase.from('library_checklist').update({ label }).eq('id', id)
    } else {
      setCardItems(prev => prev.map(i => i.id === id ? { ...i, label } : i))
      await supabase.from('card_items').update({ label, updated_at: new Date().toISOString() }).eq('id', id)
    }
  }
  const deleteIdeaStep = async (card: IdeaCard, id: string) => {
    if (card.tab === 'library') {
      setLibChecklist(prev => prev.filter(i => i.id !== id))
      await supabase.from('library_checklist').delete().eq('id', id)
    } else { await deleteCardItem(id) }
  }
  const onMyList = (ref: string) => myList.some(i => i.source_ref === ref && !i.done)
  const renderIdeasTab = () => {
    const open = IDEA_CATS.find(c => c.key === ideasOpenCat)
    const cards = open ? ideaCardsByCat[open.key] : []
    return (
      <div className="space-y-4">
        <div className="bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0]">
          <div className="text-xs uppercase tracking-[0.2em] font-semibold text-[#7a5c5c] mb-3">Life</div>
          <div className="flex gap-2">
            <input value={ideasNew} onChange={e => setIdeasNew(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addIdeaQuick() }}
              placeholder="+ New idea, sort it later" className="flex-1 min-w-0 text-sm border border-[#f0d9d0] rounded-xl px-3 py-2 bg-white text-[#3d2c2c] outline-none focus:border-[#e8917a]" />
            {ideasNew.trim() && <button onClick={addIdeaQuick} className="px-4 py-2 rounded-xl bg-[#e8917a] text-white text-sm font-medium hover:bg-[#d4745d] transition-colors">Save</button>}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4">
            {IDEA_CATS.filter(c => c.key !== 'new' || ideaCardsByCat.new.length > 0).map(c => (
              <button key={c.key} onClick={() => setIdeasOpenCat(ideasOpenCat === c.key ? null : c.key)}
                className={`rounded-2xl px-4 py-3 text-left transition-all border-2 ${ideasOpenCat === c.key ? 'shadow-sm' : 'border-transparent hover:opacity-90'}`}
                style={{ backgroundColor: c.tint, borderColor: ideasOpenCat === c.key ? c.main : 'transparent' }}>
                <div className="text-sm font-semibold" style={{ color: c.main }}>{c.label}</div>
                <div className="text-xs mt-0.5" style={{ color: c.main, opacity: 0.75 }}>{ideaCardsByCat[c.key].length} {ideaCardsByCat[c.key].length === 1 ? 'idea' : 'ideas'}</div>
              </button>
            ))}
          </div>
        </div>
        {open && (
          <div className="bg-[#fffdf9] rounded-3xl p-5 border-2" style={{ borderColor: open.tint }}>
            <div className="flex items-baseline justify-between mb-3">
              <div className="text-xs uppercase tracking-[0.2em] font-semibold" style={{ color: open.main }}>{open.label}</div>
              <button onClick={() => setIdeasOpenCat(null)} className="text-sm text-[#b8958a] hover:text-[#3d2c2c]">×</button>
            </div>
            <div className="flex gap-2 mb-3">
              <input value={ideasNewCard} onChange={e => setIdeasNewCard(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addIdeaCardInCat(open.key) }}
                placeholder={`+ Add to ${open.label}`} className="flex-1 min-w-0 text-sm border border-[#f0d9d0] rounded-xl px-3 py-2 bg-white text-[#3d2c2c] outline-none focus:border-[#e8917a]" />
              {ideasNewCard.trim() && <button onClick={() => addIdeaCardInCat(open.key)} className="px-4 py-2 rounded-xl bg-[#e8917a] text-white text-sm font-medium hover:bg-[#d4745d] transition-colors">Add</button>}
            </div>
            {cards.length === 0 && <p className="text-sm text-[#b8958a] italic">Nothing here yet.</p>}
            <div className="grid gap-3 md:grid-cols-2">
              {cards.map((card, cardIdx) => {
                const items = ideaSteps(card)
                const files = card.tab === 'library' ? libraryFiles.filter(f => f.card_id === card.id) : []
                const prev = cards[cardIdx - 1]
                const groupHead = card.tab === 'library' && card.group && (!prev || prev.group !== card.group)
                const openItems = items.filter(i => !i.completed)
                const doneCount = items.length - openItems.length
                return (
                  <React.Fragment key={card.key}>
                  {groupHead && <div className="md:col-span-2 text-[11px] uppercase tracking-[0.2em] font-semibold text-[#b8958a] pt-1">{card.group}</div>}
                  <div className={`group/card rounded-2xl p-4 border-l-4 transition-all ${ideaOverKey === card.key && ideaDragKey !== card.key ? 'ring-2 ring-[#e8917a]' : ''} ${ideaDragKey === card.key ? 'opacity-40' : ''}`}
                    style={{ backgroundColor: open.tint + '80', borderLeftColor: open.main }}
                    draggable={ideaEditKey !== card.key && ideaEditNotesKey !== card.key && !ideaEditStepId && ideasStepFor !== card.key}
                    onDragStart={() => { if (!draggingItemId) setIdeaDragKey(card.key) }}
                    onDragOver={e => { if (ideaDragKey) { e.preventDefault(); if (ideaOverKey !== card.key) setIdeaOverKey(card.key) } }}
                    onDrop={e => { if (ideaDragKey) { e.preventDefault(); dropIdeaCard(open.key, card.key) } setIdeaDragKey(null); setIdeaOverKey(null) }}
                    onDragEnd={() => { setIdeaDragKey(null); setIdeaOverKey(null) }}>
                    <div className="flex items-start gap-2">
                      <div className="flex flex-col shrink-0 -ml-1">
                        <button onClick={() => moveIdeaCard(open.key, card.key, -1)} disabled={cardIdx === 0} title="Move up" className="text-[10px] leading-none text-[#b8958a] hover:text-[#3d2c2c] disabled:opacity-20">▲</button>
                        <button onClick={() => moveIdeaCard(open.key, card.key, 1)} disabled={cardIdx === cards.length - 1} title="Move down" className="text-[10px] leading-none text-[#b8958a] hover:text-[#3d2c2c] disabled:opacity-20">▼</button>
                      </div>
                      {ideaEditKey === card.key ? (
                        <input autoFocus defaultValue={card.title}
                          onBlur={e => { const v = e.target.value.trim(); setIdeaEditKey(null); if (v && v !== card.title) saveIdeaCardText(card, { title: v }) }}
                          onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setIdeaEditKey(null) }}
                          className="flex-1 min-w-0 text-sm font-semibold text-[#3d2c2c] bg-white border border-[#f0d9d0] rounded-lg px-2 py-0.5 outline-none" />
                      ) : (
                        <div onClick={() => setIdeaEditKey(card.key)} title="Tap to edit" className="flex-1 min-w-0 text-sm font-semibold text-[#3d2c2c] break-words cursor-text">{card.title}</div>
                      )}
                      {openItems.length > 0 ? null : onMyList(`${card.tab}:${card.id}`)
                        ? <span className="text-[11px] text-[#15803D] shrink-0">✓ on My List</span>
                        : <button onClick={() => ideaToMyList(card.key, card.title, `${card.tab}:${card.id}`)} className="text-[11px] px-2 py-0.5 rounded-full bg-white text-[#7a5c5c] hover:text-[#3d2c2c] shrink-0 border border-[#f0d9d0]">→ My List</button>}
                      <button onClick={() => deleteIdeaCard(card)} title="Delete card" className="text-sm leading-none text-[#c9aea5] hover:text-[#b42318] shrink-0 md:opacity-0 md:group-hover/card:opacity-100 transition-opacity">×</button>
                    </div>
                    {ideaEditNotesKey === card.key ? (
                      <textarea autoFocus defaultValue={card.notes || ''} rows={3}
                        onBlur={e => { const v = e.target.value.trim(); setIdeaEditNotesKey(null); if (v !== (card.notes || '')) saveIdeaCardText(card, { notes: v || null }) }}
                        onKeyDown={e => { if (e.key === 'Escape') setIdeaEditNotesKey(null) }}
                        className="w-full mt-1 text-xs text-[#3d2c2c] bg-white border border-[#f0d9d0] rounded-lg px-2 py-1 outline-none" />
                    ) : card.notes ? (
                      <div onClick={() => setIdeaEditNotesKey(card.key)} title="Tap to edit" className="text-xs text-[#7a5c5c] mt-1 whitespace-pre-wrap break-words line-clamp-3 cursor-text">{card.notes}</div>
                    ) : (
                      <button onClick={() => setIdeaEditNotesKey(card.key)} className="text-[11px] text-[#c9aea5] hover:text-[#3d2c2c] mt-1 md:opacity-0 md:group-hover/card:opacity-100">+ note</button>
                    )}
                    {openItems.length > 0 && (
                      <div className="mt-2 space-y-1">
                        {openItems.map((it, itIdx) => (
                          <div key={it.id} className={`group flex items-start gap-2 rounded-md ${dragOverItemId === it.id && draggingItemId !== it.id ? 'bg-white ring-1 ring-[#e8917a]' : ''} ${draggingItemId === it.id ? 'opacity-40' : ''}`}
                            draggable
                            onDragStart={e => { e.stopPropagation(); setDraggingItemId(it.id) }}
                            onDragOver={e => { e.preventDefault(); e.stopPropagation(); if (draggingItemId && dragOverItemId !== it.id) setDragOverItemId(it.id) }}
                            onDrop={e => { e.preventDefault(); e.stopPropagation(); dropIdeaStep(card, it.id); setDraggingItemId(null); setDragOverItemId(null) }}
                            onDragEnd={() => { setDraggingItemId(null); setDragOverItemId(null) }}>
                            <span className="hidden md:block text-[#d8c2ba] text-[10px] leading-4 cursor-grab select-none shrink-0">⋮⋮</span>
                            <div className="flex flex-col shrink-0 md:hidden">
                              <button onClick={() => moveIdeaStep(card, it.id, -1)} disabled={itIdx === 0} className="text-[8px] leading-none text-[#b8958a] hover:text-[#3d2c2c] disabled:opacity-20">▲</button>
                              <button onClick={() => moveIdeaStep(card, it.id, 1)} disabled={itIdx === openItems.length - 1} className="text-[8px] leading-none text-[#b8958a] hover:text-[#3d2c2c] disabled:opacity-20">▼</button>
                            </div>
                            <input type="checkbox" checked={false} onChange={() => toggleIdeaStep(card, it)} className="mt-0.5 w-3.5 h-3.5 accent-[#e8917a] shrink-0 cursor-pointer" />
                            {ideaEditStepId === it.id ? (
                              <input autoFocus defaultValue={it.label}
                                onBlur={e => { const v = e.target.value.trim(); setIdeaEditStepId(null); if (v && v !== it.label) saveIdeaStepLabel(card, it.id, v) }}
                                onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setIdeaEditStepId(null) }}
                                className="flex-1 min-w-0 text-xs text-[#3d2c2c] bg-white border border-[#f0d9d0] rounded px-1.5 py-0.5 outline-none" />
                            ) : (
                              <span onClick={() => setIdeaEditStepId(it.id)} title="Tap to edit" className="flex-1 min-w-0 text-xs text-[#3d2c2c] break-words cursor-text">{it.label}</span>
                            )}
                            {onMyList(`${card.tab === 'library' ? 'library_checklist' : 'card_item'}:${it.id}`)
                              ? <span className="text-[10px] text-[#15803D] shrink-0">✓</span>
                              : <button onClick={() => ideaToMyList(`item-${it.id}`, it.label, `${card.tab === 'library' ? 'library_checklist' : 'card_item'}:${it.id}`)} title="Add this step to My List" className="text-[10px] px-1.5 py-0.5 rounded-full bg-white border border-[#f0d9d0] text-[#7a5c5c] hover:text-[#3d2c2c] shrink-0">→ My List</button>}
                            <button onClick={() => { if (confirm(`Delete "${it.label.slice(0, 60)}"?`)) deleteIdeaStep(card, it.id) }} title="Delete step" className="text-xs leading-none text-[#c9aea5] hover:text-[#b42318] shrink-0 md:opacity-0 md:group-hover:opacity-100 transition-opacity">×</button>
                          </div>
                        ))}
                      </div>
                    )}
                    {ideasStepFor === card.key ? (
                      <div className="flex gap-2 mt-2">
                        <input autoFocus value={ideasStepText} onChange={e => setIdeasStepText(e.target.value)}
                          onKeyDown={e => { if (e.key === 'Enter') addIdeaStep(card); if (e.key === 'Escape') { setIdeasStepFor(null); setIdeasStepText('') } }}
                          placeholder="New step" className="flex-1 min-w-0 text-xs border border-[#f0d9d0] rounded-lg px-2 py-1 bg-white text-[#3d2c2c] outline-none" />
                        <button onClick={() => addIdeaStep(card)} className="text-xs px-2 py-1 rounded-lg bg-[#e8917a] text-white">Add</button>
                        <button onClick={() => { setIdeasStepFor(null); setIdeasStepText('') }} className="text-xs text-[#b8958a]">Done</button>
                      </div>
                    ) : (
                      <button onClick={() => { setIdeasStepFor(card.key); setIdeasStepText('') }} className="mt-2 text-[11px] text-[#b8958a] hover:text-[#3d2c2c]">+ step</button>
                    )}
                    {files.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {files.map(f => (
                          <a key={f.id} href={ideaFileUrl(f.storage_path)} target="_blank" rel="noreferrer"
                            className="text-[11px] px-2 py-0.5 rounded-full bg-white border border-[#f0d9d0] text-[#7a5c5c] hover:text-[#3d2c2c] break-all">📎 {f.file_name}</a>
                        ))}
                      </div>
                    )}
                    {doneCount > 0 && <div className="text-[11px] text-[#b8958a] mt-1">{doneCount} step{doneCount === 1 ? '' : 's'} done</div>}
                  </div>
                  </React.Fragment>
                )
              })}
            </div>
            <p className="text-xs text-[#b8958a] mt-3">Tap any title, note or step to edit it. Drag cards or steps to move them.</p>
          </div>
        )}
      </div>
    )
  }
  // Main navigation (redesign step 1). Home shows Life Admin and Ideas shows Parking Lot until their new pages are built.
  const MAIN_NAV: { id: string; label: string; icon: string; tab: string }[] = [
    { id: 'home',  label: 'Home',  icon: '⌂', tab: 'home' },
    { id: 'ideas', label: 'Life', icon: '◆', tab: 'ideas' },
    { id: 'money', label: 'Money', icon: '💰', tab: 'financial' },
    { id: 'more',  label: 'More',  icon: '☰', tab: 'more' },
  ]
  const activeMainNav = activeTab === 'home' ? 'home' : activeTab === 'ideas' ? 'ideas' : activeTab === 'financial' ? 'money' : 'more'
  const moreTabs = [...tabOrder.filter(id => TAB_META[id]), ...Object.keys(TAB_META).filter(id => !tabOrder.includes(id))]
  const renderMoreView = () => (
    <div className="bg-[#fffdf9] rounded-3xl p-5 border border-[#f0d9d0]">
      <div className="text-xs uppercase tracking-[0.28em] text-[#b8958a] mb-1">More</div>
      <p className="text-sm text-[#7a5c5c] mb-4">All your tabs, just as they were.</p>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {moreTabs.map(id => (
          <button key={id} onClick={() => setActiveTab(id as any)}
            className="flex items-center gap-3 bg-[#fdf0ec] hover:bg-[#f9e3db] rounded-2xl px-4 py-3 text-left transition-colors">
            <span className="text-xl leading-none">{TAB_META[id]?.icon}</span>
            <span className="text-sm font-medium text-[#3d2c2c]">{TAB_META[id]?.label}</span>
          </button>
        ))}
        <button onClick={() => setSettingsOpen(true)}
          className="flex items-center gap-3 bg-[#fdf0ec] hover:bg-[#f9e3db] rounded-2xl px-4 py-3 text-left transition-colors">
          <span className="text-xl leading-none">⚙️</span>
          <span className="text-sm font-medium text-[#3d2c2c]">Settings</span>
        </button>
      </div>
    </div>
  )

  return (
    <main className="min-h-screen p-3 md:p-6 max-w-[1400px] mx-auto">
      {/* Header */}
      <div className="text-center mb-4 md:mb-6 relative">
        <div ref={headerWordsRef} className="text-[#b8958a] text-xs font-light uppercase tracking-widest cursor-pointer select-none" onClick={handleHeaderWordsClick}>
          {dashboardSettings?.header_words || 'STEELE LIFE'}
        </div>
        {adminMode && (<div className="absolute top-0 right-0 flex items-center gap-2"><span className="text-xs bg-[#e8917a] text-white px-2 py-1 rounded-full">ADMIN</span><button onClick={() => setEditingHeader(true)} className="text-[#7a5c5c] hover:text-[#3d2c2c] transition-colors p-1" title="Edit header words">⚙️</button></div>)}
      </div>


      {/* Desktop top nav — hidden on mobile */}
      <div className="hidden md:block bg-[#fffdf9] rounded-3xl p-4 mb-4 border border-[#f0d9d0]">
        <div className="flex flex-wrap gap-2 items-center">
          <div className="mr-4 pl-1">
            <div className="text-base font-semibold text-[#3d2c2c] tracking-wide leading-tight">STEELE LIFE</div>
            <div className="text-xs text-[#b8958a]">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'America/New_York' })}</div>
          </div>
          {MAIN_NAV.map(n => (
            <button key={n.id} onClick={() => setActiveTab(n.tab as any)}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${activeMainNav === n.id ? 'bg-[#e8917a] text-white' : 'text-[#7a5c5c] hover:text-[#3d2c2c] hover:bg-[#fdf0ec]'}`}>
              {n.label}
            </button>
          ))}
          {activeMainNav === 'more' && activeTab !== 'more' && TAB_META[activeTab] && (
            <span className="text-sm text-[#b8958a]">› {TAB_META[activeTab].label}</span>
          )}
          <button onClick={() => setSettingsOpen(true)}
            className="ml-auto text-[#b8958a] hover:text-[#3d2c2c] transition-colors p-1.5 rounded-full hover:bg-[#fdf0ec]" title="Settings">
            <span className="text-lg">⚙️</span>
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="space-y-4 md:space-y-6">
        {activeTab === 'today' && renderTodayView()}
        {activeTab === 'week' && renderWeekView()}
        {activeTab === 'roadmap' && renderRoadMapView()}
        {activeTab === 'life-admin' && renderLifeAdminView()}
        {activeTab === 'parking-lot' && renderParkingLotView()}
        {activeTab === 'calendar' && renderCalendarView()}
        {activeTab === 'thumb-equity' && renderThumbEquity()}
        {activeTab === 'nutrition' && renderNutritionView()}
        {activeTab === 'library' && renderLibraryView()}
        {activeTab === 'financial' && renderFinancialView()}
        {activeTab === 'more' && renderMoreView()}
        {activeTab === 'home' && renderHomeView()}
        {activeTab === 'ideas' && renderIdeasTab()}
      </div>

      {/* Mobile bottom tab bar */}
      <div className="fixed bottom-0 left-0 right-0 md:hidden bg-[#fffdf9] border-t border-[#f0d9d0] z-40 safe-area-pb">
        <div className="flex items-center overflow-x-auto scrollbar-hide px-2 py-1.5 gap-1">
          {MAIN_NAV.map(n => (
            <button key={n.id} onClick={() => setActiveTab(n.tab as any)}
              className={`flex-1 flex flex-col items-center gap-0.5 px-3 py-2 rounded-2xl transition-all min-w-[60px] ${activeMainNav === n.id ? 'bg-[#fdf0ec] text-[#e8917a]' : 'text-[#b8958a]'}`}>
              <span className="text-2xl leading-none">{n.icon}</span>
              <span className={`text-[10px] leading-tight font-medium ${activeMainNav === n.id ? 'text-[#e8917a]' : 'text-[#b8958a]'}`}>{n.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Settings Panel */}
      {settingsOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-end md:items-center justify-center z-50 p-4" onClick={() => setSettingsOpen(false)}>
          <div className="bg-[#fffdf9] rounded-2xl p-5 w-full max-w-sm space-y-4 shadow-xl max-h-[85vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#3d2c2c]">⚙️ Settings</h3>
              <button onClick={() => setSettingsOpen(false)} className="text-[#b8958a] hover:text-[#3d2c2c] text-lg">×</button>
            </div>
            <div>
              <div className="text-xs uppercase tracking-widest text-[#b8958a] mb-2">Visible Tabs</div>
              <div className="space-y-2">
                {tabOrder.filter(id => TAB_META[id]).map(id => {
                  const isHidden = hiddenTabs.includes(id)
                  return (
                    <div key={id} className="flex items-center justify-between">
                      <span className="text-sm text-[#3d2c2c]">{TAB_META[id]?.label}</span>
                      <button onClick={async () => {
                        const next = isHidden ? hiddenTabs.filter(t => t !== id) : [...hiddenTabs, id]
                        setHiddenTabs(next)
                        await supabase.from('user_prefs').upsert({ key: 'hiddenTabs', value: next, updated_at: new Date().toISOString() })
                        if (!isHidden && activeTab === id) {
                          const firstVisible = tabOrder.find(t => t !== id && !next.includes(t))
                          if (firstVisible) setActiveTab(firstVisible as any)
                        }
                      }}
                        className={`w-11 h-6 rounded-full transition-colors relative ${isHidden ? 'bg-[#f0d9d0]' : 'bg-[#e8917a]'}`}>
                        <span className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-all ${isHidden ? 'left-1' : 'left-6'}`} />
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
            <p className="text-xs text-[#b8958a]">Hidden tabs are still running in the background — all data is preserved.</p>
            <div>
              <div className="text-xs uppercase tracking-widest text-[#b8958a] mb-2">Tab Order</div>
              <div className="space-y-1">
                {tabOrder.filter(id => TAB_META[id]).map((id, i, arr) => (
                  <div key={id} className="flex items-center gap-2 bg-[#fdf0ec] rounded-xl px-3 py-2">
                    <span className="text-sm text-[#3d2c2c] flex-1">{TAB_META[id]?.label}</span>
                    <button disabled={i === 0} onClick={async () => {
                      const next = [...tabOrder]
                      const ai = next.indexOf(id)
                      if (ai <= 0) return
                      ;[next[ai - 1], next[ai]] = [next[ai], next[ai - 1]]
                      setTabOrder(next)
                      await supabase.from('user_prefs').upsert({ key: 'tabOrder', value: next, updated_at: new Date().toISOString() })
                    }} className="text-[11px] text-[#b8958a] hover:text-[#3d2c2c] disabled:opacity-20 transition-colors px-1">▲</button>
                    <button disabled={i === arr.length - 1} onClick={async () => {
                      const next = [...tabOrder]
                      const ai = next.indexOf(id)
                      if (ai >= next.length - 1) return
                      ;[next[ai], next[ai + 1]] = [next[ai + 1], next[ai]]
                      setTabOrder(next)
                      await supabase.from('user_prefs').upsert({ key: 'tabOrder', value: next, updated_at: new Date().toISOString() })
                    }} className="text-[11px] text-[#b8958a] hover:text-[#3d2c2c] disabled:opacity-20 transition-colors px-1">▼</button>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-widest text-[#b8958a] mb-2">Abundance Sources</div>
              <div className="space-y-1">
                {abundanceSources.map((src, i) => (
                  <div key={`${src}-${i}`} className="flex items-center gap-2 bg-[#fdf0ec] rounded-xl px-3 py-1.5">
                    <input defaultValue={src}
                      onBlur={async e => {
                        const v = e.target.value.trim()
                        if (!v || v === src || abundanceSources.includes(v)) { e.target.value = src; return }
                        const next = abundanceSources.map(x => x === src ? v : x)
                        await saveAbundanceSources(next)
                        if (abSource === src) setAbSource(v)
                        setAbundance(prev => prev.map(x => x.source === src ? { ...x, source: v } : x))
                        await supabase.from('abundance_log').update({ source: v }).eq('source', src)
                      }}
                      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
                      className="flex-1 text-sm text-[#3d2c2c] bg-transparent outline-none focus:bg-white rounded px-1 min-w-0" />
                    <button disabled={abundanceSources.length <= 1} onClick={async () => {
                      const next = abundanceSources.filter(x => x !== src)
                      await saveAbundanceSources(next)
                      if (abSource === src) setAbSource(next[0])
                    }} className="text-[#b8958a] hover:text-red-400 text-sm disabled:opacity-20" title="Remove">×</button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <input value={newAbSource} onChange={e => setNewAbSource(e.target.value)} placeholder="Add a source"
                    onKeyDown={async e => { if (e.key === 'Enter' && newAbSource.trim() && !abundanceSources.includes(newAbSource.trim())) { await saveAbundanceSources([...abundanceSources, newAbSource.trim()]); setNewAbSource('') } }}
                    className="flex-1 text-sm bg-white rounded-xl px-3 py-1.5 border border-[#f0d9d0] text-[#3d2c2c] placeholder-[#b8958a] outline-none focus:border-[#e8917a] min-w-0" />
                  <button onClick={async () => { if (newAbSource.trim() && !abundanceSources.includes(newAbSource.trim())) { await saveAbundanceSources([...abundanceSources, newAbSource.trim()]); setNewAbSource('') } }}
                    className="text-sm bg-[#e8917a] text-white rounded-xl px-3">Add</button>
                </div>
                <p className="text-[10px] text-[#b8958a]">Renaming a source also updates past entries. Removing one keeps past entries as they are. The paycheck switch hides any source with "paycheck" in its name.</p>
              </div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-widest text-[#b8958a] mb-2">Financial PIN</div>
              <button onClick={() => { setShowChangePinModal(true); setChangePinCurrent(''); setChangePinNew(''); setChangePinError('') }}
                className="w-full text-sm text-[#3d2c2c] bg-[#fdf0ec] hover:bg-[#f0d9d0] border border-[#f0d9d0] rounded-xl py-2 transition-colors">🔒 Change Financial PIN</button>
            </div>
          </div>
        </div>
      )}

      {/* Change PIN modal */}
      {showChangePinModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowChangePinModal(false)}>
          <div className="bg-[#fffdf9] rounded-2xl p-5 w-full max-w-xs space-y-3 shadow-xl" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-semibold text-[#3d2c2c]">Change Financial PIN</h3>
            <input type="password" value={changePinCurrent} onChange={e => { setChangePinCurrent(e.target.value); setChangePinError('') }}
              placeholder="Current PIN" className="w-full bg-[#fdf0ec] rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] outline-none focus:border-[#e8917a] tracking-widest text-center" />
            <input type="password" value={changePinNew} onChange={e => { setChangePinNew(e.target.value); setChangePinError('') }}
              placeholder="New PIN" className="w-full bg-[#fdf0ec] rounded-xl px-3 py-2 text-sm border border-[#f0d9d0] text-[#3d2c2c] outline-none focus:border-[#e8917a] tracking-widest text-center" />
            {changePinError && <p className="text-xs text-red-400 text-center">{changePinError}</p>}
            <div className="flex gap-2">
              <button onClick={() => {
                if (changePinCurrent !== '500K') { setChangePinError('Current PIN is incorrect'); return }
                if (!changePinNew.trim()) { setChangePinError('New PIN cannot be empty'); return }
                alert(`PIN updated to: ${changePinNew} — update it in your dashboard settings next deploy.`)
                setShowChangePinModal(false)
              }} className="flex-1 bg-[#e8917a] text-white text-sm rounded-xl py-2 hover:bg-[#d4745d] transition-colors">Update PIN</button>
              <button onClick={() => setShowChangePinModal(false)} className="flex-1 bg-white text-[#7a5c5c] text-sm rounded-xl py-2 border border-[#f0d9d0]">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Full Calendar View */}
      {renderFullCalendar()}

      {/* Edit Modal */}
      {editingTask && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => setEditingTask(null)}>
          <div className="bg-[#fffaf6] rounded-xl p-6 w-full max-w-md space-y-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-[#6f5460]">
              {editingTask.folder === 'daily-digest' || editingTask.folder === 'send-outs' ? 'Edit Item' : 'Edit Task'}
            </h3>

            <input
              className="w-full bg-[#f3e5ea] text-[#6f5460] rounded-lg px-3 py-2 text-sm border border-[#e4cfd7] focus:border-blue-500 outline-none"
              value={editingTask.title}
              onChange={e => setEditingTask({ ...editingTask, title: e.target.value })}
              placeholder="Title"
            />

            {/* Only show task-specific fields for regular tasks */}
            {editingTask.folder !== 'daily-digest' && editingTask.folder !== 'send-outs' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-[#a68592] mb-1 block">Priority</label>
                    <select
                      className="w-full bg-[#f3e5ea] text-[#6f5460] rounded-lg px-3 py-2 text-sm border border-[#e4cfd7] outline-none"
                      value={editingTask.priority}
                      onChange={e => setEditingTask({ ...editingTask, priority: e.target.value })}
                    >
                      <option value="none">None</option>
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-[#a68592] mb-1 block">Owner</label>
                    <select
                      className="w-full bg-[#f3e5ea] text-[#6f5460] rounded-lg px-3 py-2 text-sm border border-[#e4cfd7] outline-none"
                      value={editingTask.owner}
                      onChange={e => setEditingTask({ ...editingTask, owner: e.target.value })}
                    >
                      <option value="jaclyn">Jaclyn</option>
                      <option value="river">River</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs text-[#a68592] mb-1 block">Due Date</label>
                  <input
                    type="date"
                    className="w-full bg-[#f3e5ea] text-[#6f5460] rounded-lg px-3 py-2 text-sm border border-[#e4cfd7] outline-none"
                    value={editingTask.due_date || ''}
                    onChange={e => setEditingTask({ ...editingTask, due_date: e.target.value || null })}
                  />
                </div>

                <div>
                  <label className="text-xs text-[#a68592] mb-1 block">Folder</label>
                  <select
                    className="w-full bg-[#f3e5ea] text-[#6f5460] rounded-lg px-3 py-2 text-sm border border-[#e4cfd7] outline-none"
                    value={editingTask.folder || ''}
                    onChange={e => setEditingTask({ ...editingTask, folder: e.target.value || '' })}
                  >
                    <option value="">None</option>
                    {folders.map(f => (
                      <option key={f.id} value={f.name}>{f.name}</option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div>
              <label className="text-xs text-[#a68592] mb-1 block">Notes</label>
              <textarea
                className="w-full bg-[#f3e5ea] text-[#6f5460] rounded-lg px-3 py-2 text-sm border border-[#e4cfd7] outline-none resize-none"
                rows={3}
                value={editingTask.notes || ''}
                onChange={e => setEditingTask({ ...editingTask, notes: e.target.value || '' })}
                placeholder="Notes..."
              />
            </div>

            <div className="flex gap-3 pt-2">
              <button
                onClick={() => saveTask(editingTask)}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-[#6f5460] rounded-lg py-2 text-sm font-medium transition-colors"
              >
                Save
              </button>
              <button
                onClick={() => deleteTask(editingTask.id)}
                className="bg-red-600/20 hover:bg-red-600/40 text-red-400 rounded-lg px-4 py-2 text-sm font-medium transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* School test or due date details (from River or added by hand) */}
      {schoolDetailId && (() => {
        const it = riverItems.find(i => i.id === schoolDetailId)
        if (!it) return null
        const k = homeColor(it.kid || '')
        const close = () => setSchoolDetailId(null)
        return (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={close}>
            <div className="bg-[#fffdf9] w-full max-w-md rounded-2xl p-5 border border-[#f5c2dd]" onClick={e => e.stopPropagation()}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] uppercase tracking-[0.15em] font-semibold text-[#DB2777]">School</div>
                  <div className={`text-base font-semibold text-[#3d2c2c] mt-0.5 break-words ${it.done ? 'line-through opacity-60' : ''}`}>{it.kid && <span style={{ color: k.main }}>{k.label}, </span>}{it.subject}</div>
                  <div className="text-sm text-[#7a5c5c]">{it.event_date ? riverDayLabel(it.event_date) : ''}</div>
                </div>
                <button onClick={close} className="text-[#b8958a] hover:text-[#3d2c2c] text-lg leading-none">×</button>
              </div>
              {it.summary && <div className="text-sm text-[#7a5c5c] mt-2 break-words">{it.summary}</div>}
              {it.bring && <div className="text-sm text-[#7a5c5c] mt-1 break-words">🎒 {it.bring}</div>}
              <div className="flex flex-wrap gap-2 mt-4">
                <button onClick={() => setRiverDone(it, !it.done)} className="text-xs px-3 py-1.5 rounded-lg bg-[#DB2777] text-white font-medium hover:bg-[#BE185D]">{it.done ? 'Undo' : 'Handled'}</button>
                {it.gmail_url && <a href={riverEmailLink(it)} target="_blank" rel="noopener noreferrer" className="text-xs px-3 py-1.5 rounded-lg bg-white border border-[#f0d9d0] text-[#7a5c5c]">Open email</a>}
                <button onClick={() => { close(); hideRiverItem(it) }} className="text-xs px-3 py-1.5 rounded-lg bg-white border border-[#f0d9d0] text-[#b8958a] hover:text-[#B42318] ml-auto">Delete</button>
              </div>
            </div>
          </div>
        )
      })()}
      {/* Sports event details (read from the Sports app) */}
      {sportsDetail && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setSportsDetail(null)}>
          <div className="bg-[#fffdf9] w-full max-w-md rounded-2xl p-5 border border-[#f0d9d0]" onClick={e => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] uppercase tracking-[0.15em] font-semibold" style={{ color: getFolderColor(sportsDetail.child_name || '') }}>From your sports app</div>
                <div className="text-base font-semibold text-[#3d2c2c] mt-0.5">{sportsTitle(sportsDetail)}</div>
                <div className="text-sm text-[#7a5c5c]">{new Date(sportsDetail.event_date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}{sportsDetail.event_time ? `, ${sportsTime(sportsDetail.event_time)}` : ', time TBD'}</div>
              </div>
              <button onClick={() => setSportsDetail(null)} className="text-[#b8958a] hover:text-[#3d2c2c] text-lg leading-none">×</button>
            </div>
            <div className="mt-3 space-y-1 text-sm">
              {SPORTS_LABELS.map(([k, label]) => (sportsDetail as any)[k] ? <div key={k} className="break-words"><span className="text-[#b8958a]">{label}: </span><span className="text-[#3d2c2c]">{(sportsDetail as any)[k]}</span></div> : null)}
            </div>
            <a href="https://steele-broz-sports-schedule-command.vercel.app" target="_blank" rel="noopener noreferrer" className="mt-4 block text-center text-sm py-2 rounded-xl bg-white border border-[#f0d9d0] text-[#7a5c5c] hover:text-[#3d2c2c]">Open sports app to edit</a>
          </div>
        </div>
      )}

      {/* Event Details Modal */}
      {editingEvent && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => setEditingEvent(null)}>
          <div className="bg-[#fffaf6] w-full max-w-md max-h-[90vh] flex flex-col rounded-xl" onClick={e => e.stopPropagation()}>
            {/* Header */}
            <div className="p-6 border-b border-[#e4cfd7]">
              <h3 className="text-lg font-bold text-[#6f5460]">Event Details</h3>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">

            <div>
              <label className="text-xs text-[#a68592] mb-1 block">Title</label>
              <input
                className="w-full bg-[#f3e5ea] text-[#6f5460] rounded-lg px-3 py-2 text-sm border border-[#e4cfd7] focus:border-blue-500 outline-none"
                value={editingEvent.title}
                onChange={e => setEditingEvent({ ...editingEvent, title: e.target.value })}
                placeholder="Event title"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-[#a68592] mb-1 block">Folder</label>
                <select
                  className="w-full bg-[#f3e5ea] text-[#6f5460] rounded-lg px-3 py-2 text-sm border border-[#e4cfd7] outline-none"
                  value={editingEvent.folder || 'PERSONAL'}
                  onChange={e => setEditingEvent({ ...editingEvent, folder: e.target.value })}
                >
                  {folders.map(f => (
                    <option key={f.id} value={f.name}>{f.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-[#a68592] mb-1 block">Date</label>
                <input
                  type="date"
                  className="w-full bg-[#f3e5ea] text-[#6f5460] rounded-lg px-3 py-2 text-sm border border-[#e4cfd7] outline-none"
                  value={editingEvent.date}
                  onChange={e => setEditingEvent({ ...editingEvent, date: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-[#a68592] mb-1 block">Start Time</label>
                <input
                  type="time"
                  className="w-full bg-[#f3e5ea] text-[#6f5460] rounded-lg px-3 py-2 text-sm border border-[#e4cfd7] outline-none"
                  value={editingEvent.time || ''}
                  onChange={e => setEditingEvent({ ...editingEvent, time: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs text-[#a68592] mb-1 block">End Time</label>
                <input
                  type="time"
                  className="w-full bg-[#f3e5ea] text-[#6f5460] rounded-lg px-3 py-2 text-sm border border-[#e4cfd7] outline-none"
                  value={editingEvent.endTime || ''}
                  onChange={e => setEditingEvent({ ...editingEvent, endTime: e.target.value })}
                  placeholder="Optional"
                />
                <div className="text-xs text-[#b497a1] mt-1">Optional</div>
              </div>
            </div>

            <div>
              <label className="text-xs text-[#a68592] mb-1 block">Description</label>
              <textarea
                className="w-full bg-[#f3e5ea] text-[#6f5460] rounded-lg px-3 py-2 text-sm border border-[#e4cfd7] outline-none resize-none"
                rows={3}
                value={editingEvent.description || ''}
                onChange={e => setEditingEvent({ ...editingEvent, description: e.target.value })}
                placeholder="Event notes..."
              />
            </div>

            {/* Repeat Section */}
            <div className="border-t border-[#e4cfd7] pt-4">
              <label className="text-xs text-[#a68592] mb-2 block">Repeat</label>
              <select
                className="w-full bg-[#f3e5ea] text-[#6f5460] rounded-lg px-3 py-2 text-sm border border-[#e4cfd7] outline-none mb-3"
                value={recurrenceType}
                onChange={e => setRecurrenceType(e.target.value as 'none' | 'weekly' | 'every4weeks')}
              >
                <option value="none">None</option>
                <option value="weekly">Weekly</option>
                <option value="every4weeks">Every 4 Weeks</option>
              </select>

              {recurrenceType === 'weekly' && (
                <div className="mb-3">
                  <label className="text-xs text-[#a68592] mb-2 block">Days</label>
                  <div className="grid grid-cols-7 gap-1">
                    {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, index) => {
                      const dayValue = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'][index]
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => {
                            setWeeklyDays(prev => 
                              prev.includes(dayValue) 
                                ? prev.filter(d => d !== dayValue)
                                : [...prev, dayValue]
                            )
                          }}
                          className={`py-1 px-2 rounded text-xs font-medium transition-colors ${
                            weeklyDays.includes(dayValue)
                              ? 'bg-blue-600 text-[#6f5460]'
                              : 'bg-[#f3e5ea] text-[#a68592] hover:text-[#6f5460] border border-gray-600'
                          }`}
                        >
                          {day}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {recurrenceType !== 'none' && (
                <div>
                  <label className="text-xs text-[#a68592] mb-2 block">End Condition</label>
                  <div className="flex gap-2 mb-2">
                    <button
                      type="button"
                      onClick={() => setRecurrenceEndType('date')}
                      className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                        recurrenceEndType === 'date'
                          ? 'bg-blue-600 text-[#6f5460]'
                          : 'bg-[#f3e5ea] text-[#a68592] hover:text-[#6f5460] border border-gray-600'
                      }`}
                    >
                      Until Date
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecurrenceEndType('count')}
                      className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                        recurrenceEndType === 'count'
                          ? 'bg-blue-600 text-[#6f5460]'
                          : 'bg-[#f3e5ea] text-[#a68592] hover:text-[#6f5460] border border-gray-600'
                      }`}
                    >
                      # of Times
                    </button>
                  </div>
                  {recurrenceEndType === 'date' ? (
                    <input
                      type="date"
                      className="w-full bg-[#f3e5ea] text-[#6f5460] rounded-lg px-3 py-2 text-sm border border-[#e4cfd7] outline-none"
                      value={recurrenceEndDate}
                      onChange={e => setRecurrenceEndDate(e.target.value)}
                    />
                  ) : (
                    <input
                      type="number"
                      className="w-full bg-[#f3e5ea] text-[#6f5460] rounded-lg px-3 py-2 text-sm border border-[#e4cfd7] outline-none"
                      value={recurrenceCount}
                      onChange={e => setRecurrenceCount(parseInt(e.target.value) || 1)}
                      min="1"
                      max="100"
                      placeholder="Number of occurrences"
                    />
                  )}
                </div>
              )}
            </div>

            {/* Mobile-only Move Section */}
            <div className="md:hidden border-t border-[#e4cfd7] pt-4 pointer-events-auto">
              <label className="text-xs text-[#a68592] mb-2 block">Move Event</label>
              <div className="flex gap-2">
                <button
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    moveEventToTomorrow(editingEvent)
                  }}
                  className="flex-1 bg-[#f3e5ea] hover:bg-[#252545] text-[#6f5460] rounded-lg py-2 text-xs font-medium transition-colors border border-gray-600 touch-manipulation"
                  style={{ touchAction: 'manipulation' }}
                >
                  Tomorrow
                </button>
                <button
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    moveEventToNextWeek(editingEvent)
                  }}
                  className="flex-1 bg-[#f3e5ea] hover:bg-[#252545] text-[#6f5460] rounded-lg py-2 text-xs font-medium transition-colors border border-gray-600 touch-manipulation"
                  style={{ touchAction: 'manipulation' }}
                >
                  Next Week
                </button>
                <button
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    openDatePicker(editingEvent)
                  }}
                  className="flex-1 bg-[#f3e5ea] hover:bg-[#252545] text-[#6f5460] rounded-lg py-2 text-xs font-medium transition-colors border border-gray-600 touch-manipulation"
                  style={{ touchAction: 'manipulation' }}
                >
                  Pick Date
                </button>
              </div>
              
              {/* TEMP: On-screen debug info */}
              {debugInfo && (
                <div className="mt-3 p-2 bg-gray-800 rounded text-xs text-[#8b6f79] font-mono whitespace-pre-line">
                  {debugInfo}
                </div>
              )}
            </div>

            {/* Debug info - Always visible */}
            {debugInfo && (
              <div className="p-3 bg-gray-800 rounded text-xs text-[#8b6f79] font-mono whitespace-pre-line max-h-40 overflow-y-auto">
                {debugInfo}
              </div>
            )}

            {/* Duplicate Section */}
            <div className="border-t border-[#e4cfd7] pt-4">
              <label className="text-xs text-[#a68592] mb-2 block">Duplicate</label>
              <div className="flex gap-2">
                <button
                  onClick={() => duplicateEvent(editingEvent, 'next-week')}
                  className="flex-1 bg-[#f3e5ea] hover:bg-[#252545] text-[#6f5460] rounded-lg py-2 text-xs font-medium transition-colors border border-gray-600"
                >
                  Next Week
                </button>
                <button
                  onClick={() => duplicateEvent(editingEvent, 'pick-date')}
                  className="flex-1 bg-[#f3e5ea] hover:bg-[#252545] text-[#6f5460] rounded-lg py-2 text-xs font-medium transition-colors border border-gray-600"
                >
                  Pick Date
                </button>
              </div>
            </div>
            </div>

            {/* Sticky Footer */}
            <div className="p-6 border-t border-[#e4cfd7] bg-[#fffaf6]">
              <div className="flex gap-3">
                <button
                  onClick={() => saveEvent(editingEvent)}
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-[#6f5460] rounded-lg py-2 text-sm font-medium transition-colors"
                >
                  Save Changes
                </button>
                <button
                  onClick={() => deleteEventById(editingEvent.id)}
                  className="bg-red-600/20 hover:bg-red-600/40 text-red-400 rounded-lg px-4 py-2 text-sm font-medium transition-colors"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Vision Statement Modal */}
      {editingVision && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => setEditingVision(false)}>
          <div className="bg-[#fffaf6] rounded-xl p-6 w-full max-w-lg space-y-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-[#6f5460]">Edit Vision Statement</h3>

            <div>
              <label className="text-xs text-[#a68592] mb-1 block">Vision Statement</label>
              <textarea
                className="w-full bg-[#f3e5ea] text-[#6f5460] rounded-lg px-3 py-3 text-sm border border-[#e4cfd7] focus:border-blue-500 outline-none resize-none"
                rows={6}
                value={visionText}
                onChange={e => setVisionText(e.target.value)}
                placeholder="Enter your vision statement..."
              />
            </div>

            <div className="flex gap-3 pt-2">
              <button
                onClick={saveVisionStatement}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-[#6f5460] rounded-lg py-2 text-sm font-medium transition-colors"
              >
                Save
              </button>
              <button
                onClick={() => {
                  setVisionText(dashboardSettings?.vision_statement || '')
                  setEditingVision(false)
                }}
                className="bg-gray-600/20 hover:bg-gray-600/40 text-[#a68592] rounded-lg px-4 py-2 text-sm font-medium transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Header Words Modal */}
      {editingHeader && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => setEditingHeader(false)}>
          <div className="bg-[#fffaf6] rounded-xl p-6 w-full max-w-lg space-y-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-[#6f5460]">Edit Header Words</h3>

            <div>
              <label className="text-xs text-[#a68592] mb-1 block">Header Words (separated by ·)</label>
              <input
                className="w-full bg-[#f3e5ea] text-[#6f5460] rounded-lg px-3 py-3 text-sm border border-[#e4cfd7] focus:border-blue-500 outline-none"
                value={headerWords}
                onChange={e => setHeaderWords(e.target.value)}
                placeholder="FAMILY · WEALTH · LOVE · CONNECTION · HEALTH · PEACE · HAPPINESS"
              />
              <div className="text-xs text-[#b497a1] mt-1">
                Tip: Use the · character to separate words (Alt+0183 or Option+Shift+9)
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                onClick={saveHeaderWords}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-[#6f5460] rounded-lg py-2 text-sm font-medium transition-colors"
              >
                Save
              </button>
              <button
                onClick={() => {
                  setHeaderWords(dashboardSettings?.header_words || '')
                  setEditingHeader(false)
                }}
                className="bg-gray-600/20 hover:bg-gray-600/40 text-[#a68592] rounded-lg px-4 py-2 text-sm font-medium transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
