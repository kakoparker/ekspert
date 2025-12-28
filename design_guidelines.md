# Design Guidelines for ekspert.ai Platform

## Design Approach
**System-Based Approach**: Modern professional design system inspired by Linear's clarity and Notion's data organization, optimized for productivity and information density.

**Core Principles**:
- Information clarity over decoration
- Efficient workflows with minimal cognitive load
- Professional credibility through refined details
- Consistent patterns across all data management sections

---

## Typography System

**Font Family**: Inter (already loaded)

**Hierarchy**:
- Page Titles: `text-3xl font-semibold` (30px)
- Section Headers: `text-xl font-semibold` (20px)
- Subsection Headers: `text-base font-medium` (16px)
- Body Text: `text-sm font-normal` (14px)
- Labels/Meta: `text-xs font-medium uppercase tracking-wide` (12px)
- Helper Text: `text-xs font-normal` (12px)

---

## Layout & Spacing System

**Tailwind Units**: Consistently use 2, 4, 6, 8, 12, 16 for spacing
- Tight spacing (cards, forms): p-4, p-6
- Section padding: p-8, p-12
- Page margins: p-8 to p-16
- Element gaps: gap-4, gap-6, gap-8

**Grid Patterns**:
- Service/Product Cards: `grid-cols-1 md:grid-cols-2 lg:grid-cols-3`
- Team Members: `grid-cols-1 md:grid-cols-2 lg:grid-cols-3`
- Portfolio Projects: `grid-cols-1 lg:grid-cols-2`
- Document Lists: Single column with clear rows

**Container Strategy**:
- Main content: `max-w-7xl mx-auto`
- Forms: `max-w-4xl`
- Chat interface: `max-w-5xl`

---

## Component Library

### Navigation
- **Sidebar Navigation**: Fixed left sidebar (240px width) with clear section links, active state emphasis, icon + text labels
- **Mobile**: Collapsible hamburger menu converting sidebar to overlay

### Forms & Inputs
- **Text Inputs**: Bordered with subtle shadow, rounded corners (rounded-lg), clear labels above, placeholder text in muted tone
- **Textareas**: Similar styling, min-height for multi-line content
- **Select Dropdowns**: Chevron icon, consistent height with inputs
- **Buttons**: Primary (solid), Secondary (outlined), Tertiary (ghost) - all with hover states
- **Multi-select Tags**: Pill-shaped badges with remove icons

### Cards & Containers
- **Project Cards**: Image thumbnail (if available), title, year badge, country badge, summary text, validation status indicator, document count, CTA buttons
- **Team Member Cards**: Circular avatar, name, role subtitle, summary snippet, document count badge
- **Service Cards**: Icon or image, title, description, type badge
- **Document Rows**: File icon, name, type badge, size, upload date, action buttons (view/download/delete)

### Data Display
- **Validation Status Badges**: 
  - Not-validated: neutral gray outline
  - Semi-validated: warning amber outline
  - Validated: success green outline
- **Stat Cards**: Large number, label, subtle background
- **Empty States**: Icon, message, CTA button

### Chat Interface (ProfileGPT)
- **Message Bubbles**: User (right-aligned, primary color bg), AI (left-aligned, subtle gray bg)
- **Input Area**: Fixed bottom with attachment button, text input, send button
- **Attachments Preview**: Small thumbnails with file names

### Brochure Preview
- **Live Preview Card**: Bordered container showing formatted profile
- **Print Controls**: Download/Print buttons, format options
- **Brand Color Pickers**: Visual swatches with hex input

---

## Reference Hub & Document Management

- **Section Tabs**: Horizontal tabs for Legal/Financial/Marketing sections
- **Upload Zone**: Dashed border dropzone with icon and helper text
- **Document Grid**: Consistent row height, icon + name + metadata + actions

---

## Animations

**Minimal & Purposeful**:
- Hover state: subtle scale or shadow lift (transition-all duration-200)
- Page transitions: None (instant navigation)
- Loading states: Simple spinner or skeleton screens
- Modals: Fade in (opacity)

**Avoid**: Scroll animations, parallax, elaborate transitions

---

## Images

**Usage Strategy**:
- **NO hero images** - This is a data management tool, not a marketing site
- **Team Member Avatars**: Circular, 80px-120px diameter, placeholder initials if no image
- **Portfolio Project Images**: 16:9 ratio thumbnails, 300px-400px wide in cards
- **Service Icons**: Simple iconography (Lucide icons), no decorative images
- **Document Type Icons**: PDF, DOCX, Image icons from Lucide
- **Logo Upload**: Company logo in header/brochure, max 200px width

---

## Page-Specific Layouts

**Company Info Page**: Two-column layout (form left, preview right on desktop), stack on mobile

**Team Page**: Grid of member cards with add button, expandable details modal

**Portfolio Page**: Grid of project cards with filters (country, validation status, year), modal for full project details

**Reference Hub**: Tabbed sections with document upload zones and organized lists

**ProfileGPT (Tools)**: Full-height chat interface with persistent input, scrollable message area

**Brochure Preview**: Split view (editor left, live preview right), print-optimized styling

---

## Mobile Responsiveness

- Sidebar collapses to hamburger menu
- Two-column layouts stack to single column
- Card grids: 3 cols → 2 cols → 1 col
- Forms remain single column, full width
- Chat interface: Fixed input remains at bottom