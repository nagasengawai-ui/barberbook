# BarberBook — Professional Owner & Business Profile Module

Implement a complete production-ready Owner Profile and Business Profile module in the existing BarberBook SaaS project.

IMPORTANT:
- First inspect the existing project structure, database schema, authentication, owner dashboard, API routes and UI components.
- Do not rebuild the application.
- Do not overwrite unrelated existing work.
- Before editing any existing file, create a timestamped backup.
- Reuse existing design system, API utilities, authentication and database conventions.
- Do not use mock data or hardcoded demo profiles.
- Do not break existing booking, subscription, tenant, branch or staff functionality.

## 1. OWNER PROFILE

Create a professional owner profile section with:

- Full name
- Profile photo
- Email address
- Mobile number
- Designation
- Preferred language
- Account creation date
- Change password option
- Account security information

Email and account identity must follow existing authentication rules.

## 2. BUSINESS PROFILE

Create a separate Business Profile section with:

- Business / shop name
- Business logo
- Cover/banner image
- Business category
- Business description
- Business email
- Primary phone
- WhatsApp number
- Website URL
- GSTIN (optional)
- Business registration number (optional)
- Established year
- Currency
- Business address
- Area/locality
- City
- State
- Country
- PIN/postal code
- Google Maps location or map URL

## 3. BUSINESS HOURS

Allow owners to configure each weekday independently:

- Opening time
- Closing time
- Closed toggle
- Break start/end time
- Multiple time slots if existing architecture supports them

Validate time ranges and prevent invalid schedules.

## 4. SERVICES AND BUSINESS INFORMATION

Display existing business services in the profile.

Allow authorized owners to manage:

- Service name
- Category
- Description
- Price
- Duration
- Active/inactive status

Reuse existing service management APIs and database tables. Do not create duplicate service systems.

## 5. BRANCH MANAGEMENT

Support multiple branches if the existing project supports branches.

Each branch should have:

- Branch name
- Address
- Phone
- Contact person
- Business hours
- Active/inactive status

Respect tenant isolation and existing permissions.

## 6. SOCIAL MEDIA

Optional fields:

- Instagram
- Facebook
- YouTube
- LinkedIn
- X
- WhatsApp

Validate URLs before saving.

## 7. BUSINESS GALLERY

Add image gallery management:

- Upload business photos
- Preview images
- Delete images
- Set cover image
- Set business logo

Use existing upload/storage infrastructure. Validate file types and size. Never store image binaries directly in PostgreSQL unless the current architecture explicitly requires it.

## 8. PUBLIC BUSINESS PROFILE

Create a professional customer-facing business profile using the existing marketplace/shop architecture.

Display:

- Business logo and cover
- Business name and category
- Description
- Address and contact details
- Business hours
- Services and prices
- Gallery
- Social links
- Booking button

Public profile must use the correct tenant slug and never expose private owner information.

## 9. PROFILE COMPLETION

Create a dynamic completion score from 0 to 100%.

Calculate it from actual saved profile fields.

Show:
- Completion percentage
- Progress bar
- Missing information
- Quick links to complete missing sections

Do not count optional fields as mandatory.

## 10. OWNER DASHBOARD UI

Add a professional responsive interface:

- Owner Profile
- Business Information
- Contact & Address
- Business Hours
- Services
- Branches
- Social Links
- Gallery
- Public Profile Preview

Use consistent spacing, modern cards, clean typography, validation messages, loading states, success notifications and mobile responsive layouts.

## 11. BACKEND AND DATABASE

Inspect existing tables before creating migrations.

Requirements:
- Tenant-safe queries
- Authenticated owner routes
- Role and permission checks
- Input validation
- Secure image upload
- Proper error handling
- Database constraints where appropriate
- No cross-tenant data access
- No duplicate records
- Use existing PostgreSQL connection and migration conventions

Only add migrations for genuinely missing fields or tables.

Never drop or truncate existing data.

## 12. API

Implement or extend APIs for:

- GET owner profile
- PUT update owner profile
- GET business profile
- PUT update business profile
- GET business hours
- PUT update business hours
- GET business gallery
- POST upload gallery image
- DELETE gallery image
- PUT set cover/logo
- GET profile completion
- GET public business profile

Reuse existing routes where available. Avoid duplicate endpoints.

## 13. TESTING

After implementation:

- Run frontend production build.
- Run Node syntax checks for modified backend files.
- Test owner authentication.
- Test tenant isolation.
- Test profile update and retrieval.
- Test image upload validation.
- Test public business profile.
- Verify existing booking functionality is unaffected.

Fix errors introduced by your changes.

## FINAL REPORT

At completion, provide:

1. Files created.
2. Files modified.
3. Database migrations added.
4. APIs implemented.
5. Tests executed and results.
6. Any environment variables required.
7. Any manual deployment steps.

Do not claim a feature is complete unless it is implemented and tested.
