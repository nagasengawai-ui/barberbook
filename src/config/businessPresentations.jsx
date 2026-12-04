import React from 'react';

export const HOME_PRESENTATIONS = {
  barber: {
    label: 'BARBER SHOP',
    icon: '\u2702\uFE0F',
    eyebrow: 'YOUR STYLE. YOUR TIME.',
    headline: 'Look sharp.',
    secondLine: 'Skip the wait.',
    tagline: 'Book your chair online and walk in on time.',
    actionLabel: 'Reserve your chair',
    serviceHeading: 'Choose your service.',
    serviceEyebrow: 'THE MENU',
    serviceLabel: 'GROOMING',
    serviceDescription: 'Professional grooming service.',
    emptyMessage: 'Services will appear here once the shop owner adds them.',
    visitEyebrow: 'COME THROUGH',
    visitHeading: 'Your chair is waiting.',
    artIcon: '\u2702\uFE0F',
    artTitle: 'GOOD HAIR',
    artSubtitle: 'GOOD DAY.',
    heroBackground: 'linear-gradient(125deg, #171717, #30291f)',
    accent: '#c49a52'
  },
  clinic: {
    label: 'HEALTHCARE CLINIC',
    icon: '\u{1FA7A}',
    eyebrow: 'YOUR HEALTH MATTERS',
    headline: 'Care that puts',
    secondLine: 'you first.',
    tagline: 'Book your appointment with our healthcare team.',
    actionLabel: 'Book appointment',
    serviceHeading: 'Explore our treatments.',
    serviceEyebrow: 'OUR HEALTHCARE SERVICES',
    serviceLabel: 'HEALTHCARE',
    serviceDescription: 'Professional healthcare service. Contact the clinic for details.',
    emptyMessage: 'Treatments and consultation services will appear here once the clinic adds them.',
    visitEyebrow: 'VISIT OUR CLINIC',
    visitHeading: 'Your health is our priority.',
    artIcon: '\u{1FA7A}',
    artTitle: 'QUALITY CARE',
    artSubtitle: 'HEALTH FIRST.',
    heroBackground: 'linear-gradient(125deg, #102d36, #176b70)',
    accent: '#65d6c4'
  },
  dental: {
    label: 'DENTAL CARE',
    icon: '\u{1F9B7}',
    eyebrow: 'CONFIDENT SMILES START HERE',
    headline: 'A healthier',
    secondLine: 'smile starts here.',
    tagline: 'Book your dental consultation with ease.',
    actionLabel: 'Book consultation',
    serviceHeading: 'Explore dental treatments.',
    serviceEyebrow: 'DENTAL SERVICES',
    serviceLabel: 'DENTAL CARE',
    serviceDescription: 'Professional dental care and treatment.',
    emptyMessage: 'Dental treatments will appear here once the clinic adds them.',
    visitEyebrow: 'VISIT OUR CLINIC',
    visitHeading: 'We are here for your smile.',
    artIcon: '\u{1F9B7}',
    artTitle: 'HEALTHY SMILE',
    artSubtitle: 'HAPPY YOU.',
    heroBackground: 'linear-gradient(125deg, #12354b, #287b9a)',
    accent: '#72d5e8'
  },
  salon: {
    label: 'SALON & BEAUTY',
    icon: '\u{1F487}',
    eyebrow: 'YOUR BEAUTY. YOUR MOMENT.',
    headline: 'Feel beautiful.',
    secondLine: 'Feel confident.',
    tagline: 'Discover your look and book your salon appointment.',
    actionLabel: 'Book a service',
    serviceHeading: 'Discover our services.',
    serviceEyebrow: 'BEAUTY MENU',
    serviceLabel: 'BEAUTY',
    serviceDescription: 'Professional salon and beauty service.',
    emptyMessage: 'Salon services will appear here once the owner adds them.',
    visitEyebrow: 'VISIT OUR SALON',
    visitHeading: 'Your beauty moment awaits.',
    artIcon: '\u{1F487}',
    artTitle: 'LOOK GOOD',
    artSubtitle: 'FEEL AMAZING.',
    heroBackground: 'linear-gradient(125deg, #44233b, #9a547b)',
    accent: '#f1a8c8'
  },
  spa: {
    label: 'SPA & WELLNESS',
    icon: '\u{1F33F}',
    eyebrow: 'SLOW DOWN. FEEL BETTER.',
    headline: 'Make time',
    secondLine: 'for yourself.',
    tagline: 'Book a relaxing wellness experience.',
    actionLabel: 'Book a session',
    serviceHeading: 'Explore our experiences.',
    serviceEyebrow: 'WELLNESS MENU',
    serviceLabel: 'WELLNESS',
    serviceDescription: 'Relaxing spa and wellness service.',
    emptyMessage: 'Wellness experiences will appear here once the owner adds them.',
    visitEyebrow: 'FIND YOUR CALM',
    visitHeading: 'Your time to recharge.',
    artIcon: '\u{1F33F}',
    artTitle: 'RELAX',
    artSubtitle: 'RECHARGE.',
    heroBackground: 'linear-gradient(125deg, #203d35, #537b61)',
    accent: '#b5d6a5'
  },
  gym: {
    label: 'FITNESS & GYM',
    icon: '\u{1F3CB}\uFE0F',
    eyebrow: 'YOUR FITNESS JOURNEY STARTS HERE',
    headline: 'Train stronger.',
    secondLine: 'Live better.',
    tagline: 'Book your fitness session and take the next step.',
    actionLabel: 'Book a session',
    serviceHeading: 'Choose your training.',
    serviceEyebrow: 'FITNESS PROGRAMS',
    serviceLabel: 'FITNESS',
    serviceDescription: 'Professional fitness and training service.',
    emptyMessage: 'Fitness programs will appear here once the owner adds them.',
    visitEyebrow: 'COME TRAIN WITH US',
    visitHeading: 'Your next level starts here.',
    artIcon: '\u{1F3CB}\uFE0F',
    artTitle: 'STAY STRONG',
    artSubtitle: 'KEEP MOVING.',
    heroBackground: 'linear-gradient(125deg, #242b39, #455d7a)',
    accent: '#e8b75c'
  },
  education: {
    label: 'EDUCATION & LEARNING',
    icon: '\u{1F393}',
    eyebrow: 'LEARN. GROW. ACHIEVE.',
    headline: 'Your next chapter',
    secondLine: 'starts here.',
    tagline: 'Book your class, course or learning session.',
    actionLabel: 'Book a class',
    serviceHeading: 'Explore our programs.',
    serviceEyebrow: 'COURSES & PROGRAMS',
    serviceLabel: 'EDUCATION',
    serviceDescription: 'Learning program or educational service.',
    emptyMessage: 'Courses and programs will appear here once the provider adds them.',
    visitEyebrow: 'CONNECT WITH US',
    visitHeading: 'Let us help you grow.',
    artIcon: '\u{1F393}',
    artTitle: 'KEEP LEARNING',
    artSubtitle: 'KEEP GROWING.',
    heroBackground: 'linear-gradient(125deg, #202c4c, #465e91)',
    accent: '#a9c4ff'
  },
  consulting: {
    label: 'CONSULTING SERVICES',
    icon: '\u{1F4BC}',
    eyebrow: 'EXPERT GUIDANCE. BETTER DECISIONS.',
    headline: 'Move forward',
    secondLine: 'with confidence.',
    tagline: 'Schedule a consultation with our experts.',
    actionLabel: 'Book consultation',
    serviceHeading: 'How we can help.',
    serviceEyebrow: 'OUR SERVICES',
    serviceLabel: 'CONSULTING',
    serviceDescription: 'Professional consulting service.',
    emptyMessage: 'Consulting services will appear here once the provider adds them.',
    visitEyebrow: 'GET IN TOUCH',
    visitHeading: 'Let us discuss your goals.',
    artIcon: '\u{1F4BC}',
    artTitle: 'EXPERT ADVICE',
    artSubtitle: 'CLEAR DIRECTION.',
    heroBackground: 'linear-gradient(125deg, #202a3d, #465a77)',
    accent: '#a9c6e8'
  },
  repair: {
    label: 'REPAIR & MAINTENANCE',
    icon: '\u{1F527}',
    eyebrow: 'RELIABLE SERVICE. LESS HASSLE.',
    headline: 'Repairs made',
    secondLine: 'simple.',
    tagline: 'Book a repair or maintenance service with ease.',
    actionLabel: 'Book a service',
    serviceHeading: 'What can we fix?',
    serviceEyebrow: 'OUR SERVICES',
    serviceLabel: 'REPAIR',
    serviceDescription: 'Professional repair and maintenance service.',
    emptyMessage: 'Repair services will appear here once the provider adds them.',
    visitEyebrow: 'CONTACT OUR TEAM',
    visitHeading: 'We are ready to help.',
    artIcon: '\u{1F527}',
    artTitle: 'RELIABLE WORK',
    artSubtitle: 'DONE RIGHT.',
    heroBackground: 'linear-gradient(125deg, #30343a, #626b72)',
    accent: '#e4b45e'
  }
};

export const HOME_ALIASES = {
  medical: 'clinic',
  healthcare: 'clinic',
  doctor: 'clinic',
  hospital: 'clinic',
  beauty: 'salon',
  fitness: 'gym',
  personal_care: 'barber',
  training: 'education',
  school: 'education',
  tutoring: 'education',
  maintenance: 'repair',
  service_center: 'repair',
  physiotherapy: 'clinic',
  home_services: 'repair',
  nail_studio: 'salon',
  yoga: 'gym',
  tutor: 'education',
  academy: 'education',
  photographer: 'consulting',
  pet_care: 'spa',
  other_services: 'consulting'
};

export const BOOKING_PRESENTATIONS = {
  barber: {
    label: 'BARBER SHOP',
    icon: '\u2702\uFE0F',
    heading: <>Reserve your <i>chair.</i></>,
    description: 'Choose your grooming service and preferred appointment slot.',
    staffLabel: 'Preferred barber (Optional)',
    staffPlaceholder: 'Any available barber'
  },
  clinic: {
    label: 'HEALTHCARE CLINIC',
    icon: '\u2695\uFE0F',
    heading: <>Book your <i>appointment.</i></>,
    description: 'Choose your healthcare service and preferred appointment slot.',
    staffLabel: 'Preferred doctor / practitioner (Optional)',
    staffPlaceholder: 'Any available practitioner'
  },
  dental: {
    label: 'DENTAL CARE',
    icon: '\u{1F9B7}',
    heading: <>Book your dental <i>appointment.</i></>,
    description: 'Choose your dental treatment and preferred appointment slot.',
    staffLabel: 'Preferred dentist (Optional)',
    staffPlaceholder: 'Any available dentist'
  },
  salon: {
    label: 'SALON & BEAUTY',
    icon: '\u{1F487}',
    heading: <>Book your salon <i>appointment.</i></>,
    description: 'Choose your beauty service and preferred appointment slot.',
    staffLabel: 'Preferred stylist (Optional)',
    staffPlaceholder: 'Any available stylist'
  },
  spa: {
    label: 'SPA & WELLNESS',
    icon: '\u{1F9D6}',
    heading: <>Book your wellness <i>session.</i></>,
    description: 'Choose your wellness service and preferred session.',
    staffLabel: 'Preferred therapist (Optional)',
    staffPlaceholder: 'Any available therapist'
  },
  gym: {
    label: 'FITNESS & TRAINING',
    icon: '\u{1F3CB}\uFE0F',
    heading: <>Book your training <i>session.</i></>,
    description: 'Choose your training service and preferred time slot.',
    staffLabel: 'Preferred trainer (Optional)',
    staffPlaceholder: 'Any available trainer'
  },
  education: {
    label: 'EDUCATION',
    icon: '\u{1F393}',
    heading: <>Book your learning <i>session.</i></>,
    description: 'Choose your class or session and preferred time.',
    staffLabel: 'Preferred instructor (Optional)',
    staffPlaceholder: 'Any available instructor'
  },
  consulting: {
    label: 'CONSULTING',
    icon: '\u{1F4BC}',
    heading: <>Book your <i>consultation.</i></>,
    description: 'Choose your consultation service and preferred time.',
    staffLabel: 'Preferred consultant (Optional)',
    staffPlaceholder: 'Any available consultant'
  },
  repair: {
    label: 'REPAIR SERVICES',
    icon: '\u{1F527}',
    heading: <>Book your service <i>appointment.</i></>,
    description: 'Choose your repair service and preferred time slot.',
    staffLabel: 'Preferred technician (Optional)',
    staffPlaceholder: 'Any available technician'
  }
};

export const CATEGORY_ALIASES = {
  beauty: 'salon',
  physiotherapy: 'clinic',
  fitness: 'gym',
  home_services: 'repair',
  nail_studio: 'salon',
  yoga: 'gym',
  tutor: 'education',
  academy: 'education',
  photographer: 'consulting',
  pet_care: 'spa',
  other_services: 'consulting'
};

export const CATEGORY_META = {
  barber: {
    label: 'BARBER SHOP',
    staffLabel: 'Preferred barber (Optional)',
    staffPlaceholder: 'Any available barber'
  },
  salon: {
    label: 'SALON & BEAUTY',
    staffLabel: 'Preferred stylist (Optional)',
    staffPlaceholder: 'Any available stylist'
  },
  beauty: {
    label: 'BEAUTY SERVICES',
    staffLabel: 'Preferred beauty professional (Optional)',
    staffPlaceholder: 'Any available professional'
  },
  spa: {
    label: 'SPA & WELLNESS',
    staffLabel: 'Preferred therapist (Optional)',
    staffPlaceholder: 'Any available therapist'
  },
  clinic: {
    label: 'HEALTHCARE CLINIC',
    staffLabel: 'Preferred doctor / practitioner (Optional)',
    staffPlaceholder: 'Any available practitioner'
  },
  dental: {
    label: 'DENTAL CARE',
    staffLabel: 'Preferred dentist (Optional)',
    staffPlaceholder: 'Any available dentist'
  },
  physiotherapy: {
    label: 'PHYSIOTHERAPY',
    staffLabel: 'Preferred physiotherapist (Optional)',
    staffPlaceholder: 'Any available physiotherapist'
  },
  consulting: {
    label: 'CONSULTING SERVICES',
    staffLabel: 'Preferred consultant (Optional)',
    staffPlaceholder: 'Any available consultant'
  },
  education: {
    label: 'EDUCATION',
    staffLabel: 'Preferred instructor (Optional)',
    staffPlaceholder: 'Any available instructor'
  },
  fitness: {
    label: 'FITNESS & TRAINING',
    staffLabel: 'Preferred trainer (Optional)',
    staffPlaceholder: 'Any available trainer'
  },
  repair: {
    label: 'REPAIR SERVICES',
    staffLabel: 'Preferred technician (Optional)',
    staffPlaceholder: 'Any available technician'
  },
  home_services: {
    label: 'HOME SERVICES',
    staffLabel: 'Preferred technician (Optional)',
    staffPlaceholder: 'Any available technician'
  },
  nail_studio: {
    label: 'NAIL STUDIO',
    staffLabel: 'Preferred nail artist (Optional)',
    staffPlaceholder: 'Any available nail artist'
  },
  yoga: {
    label: 'YOGA & WELLNESS',
    staffLabel: 'Preferred yoga instructor (Optional)',
    staffPlaceholder: 'Any available instructor'
  },
  tutor: {
    label: 'PRIVATE TUTORING',
    staffLabel: 'Preferred tutor (Optional)',
    staffPlaceholder: 'Any available tutor'
  },
  academy: {
    label: 'ACADEMY',
    staffLabel: 'Preferred trainer (Optional)',
    staffPlaceholder: 'Any available trainer'
  },
  photographer: {
    label: 'PHOTOGRAPHY',
    staffLabel: 'Preferred photographer (Optional)',
    staffPlaceholder: 'Any available photographer'
  },
  pet_care: {
    label: 'PET CARE',
    staffLabel: 'Preferred pet care professional (Optional)',
    staffPlaceholder: 'Any available professional'
  },
  other_services: {
    label: 'PROFESSIONAL SERVICES',
    staffLabel: 'Preferred team member (Optional)',
    staffPlaceholder: 'Any available team member'
  }
};

export const QUESTION_SETS = {
  barber: [
    { key: 'stylePreference', label: 'Preferred haircut or style' },
    { key: 'specialRequest', label: 'Any special request' }
  ],
  salon: [
    { key: 'stylePreference', label: 'Preferred style or treatment' },
    { key: 'specialRequest', label: 'Any special request' }
  ],
  beauty: [
    { key: 'treatmentPreference', label: 'Preferred beauty treatment' },
    { key: 'specialRequest', label: 'Any special request' }
  ],
  spa: [
    { key: 'sessionPreference', label: 'Preferred spa experience' },
    { key: 'specialRequest', label: 'Any session preference' }
  ],
  clinic: [
    { key: 'visitType', label: 'Appointment type (New / Follow-up)' },
    { key: 'appointmentNote', label: 'Short appointment note (Optional)' }
  ],
  dental: [
    { key: 'visitType', label: 'Appointment type (New / Follow-up)' },
    { key: 'appointmentNote', label: 'Short appointment note (Optional)' }
  ],
  physiotherapy: [
    { key: 'visitType', label: 'Session type (New / Follow-up)' },
    { key: 'sessionNote', label: 'Short session note (Optional)' }
  ],
  consulting: [
    { key: 'consultationTopic', label: 'What would you like to discuss?' },
    { key: 'specialRequest', label: 'Additional details (Optional)' }
  ],
  education: [
    { key: 'subject', label: 'Subject or course' },
    { key: 'learnerLevel', label: 'Class or learning level' }
  ],
  fitness: [
    { key: 'fitnessGoal', label: 'Fitness goal' },
    { key: 'experienceLevel', label: 'Experience level (Beginner / Intermediate / Advanced)' }
  ],
  repair: [
    { key: 'itemType', label: 'Item or device type' },
    { key: 'issueDescription', label: 'Briefly describe the issue' }
  ],
  home_services: [
    { key: 'propertyType', label: 'Property type' },
    { key: 'serviceRequirement', label: 'What service do you need?' }
  ],
  nail_studio: [
    { key: 'nailStyle', label: 'Preferred nail style or design' },
    { key: 'specialRequest', label: 'Any special request' }
  ],
  yoga: [
    { key: 'experienceLevel', label: 'Yoga experience level' },
    { key: 'sessionGoal', label: 'Session goal' }
  ],
  tutor: [
    { key: 'subject', label: 'Subject' },
    { key: 'learnerLevel', label: 'Class or learning level' }
  ],
  academy: [
    { key: 'courseInterest', label: 'Course or program of interest' },
    { key: 'learnerLevel', label: 'Current learning level' }
  ],
  photographer: [
    { key: 'shootType', label: 'Photography session type' },
    { key: 'shootLocation', label: 'Preferred shoot location (Optional)' }
  ],
  pet_care: [
    { key: 'petName', label: 'Pet name' },
    { key: 'petType', label: 'Pet type or species' },
    { key: 'serviceRequirement', label: 'Service requirement (Optional)' }
  ],
  other_services: [
    { key: 'serviceRequirement', label: 'What service do you need?' },
    { key: 'specialRequest', label: 'Additional details (Optional)' }
  ]
};

export function getHomePresentation(businessType) {
  const type = String(businessType || 'barber').toLowerCase();
  const selectedType = HOME_PRESENTATIONS[type] ? type : (HOME_ALIASES[type] || 'barber');
  return {
    selectedType,
    presentation: HOME_PRESENTATIONS[selectedType]
  };
}

export function getBookingPresentation(businessType) {
  const type = String(businessType || 'barber').toLowerCase();
  const key = BOOKING_PRESENTATIONS[type] ? type : (CATEGORY_ALIASES[type] || 'barber');

  return {
    businessType: type,
    bookingTheme: type.replace(/[^a-z0-9_-]/g, ''),
    bookingPresentation: {
      ...BOOKING_PRESENTATIONS[key],
      ...(CATEGORY_META[type] || {})
    },
    categoryQuestions: QUESTION_SETS[type] || QUESTION_SETS.other_services
  };
}
