# Eventora: Event Ticketing and Seat Reservation System

Combined content of all project documents:
1. Statement of Work (SOW #001)
2. Database Design with ER Diagram
3. Lab 2: Software Development Approach Selection
4. Lab 3: Software Requirements Specification (SRS)

---

# Part 1: Statement of Work (SOW)

**Date:** 28 July 2025 | **SOW Number:** SOW #001
**Project:** Event Ticketing & Seat Reservation System
**Team Members:** Tanvin Rahamun, Sarjil Ahmed, Sadia Afrin Mou, Raihanul Islam, Oli Mahmud

## 1. Introduction
This Statement of Work details the development of an Event Ticketing and Seat Reservation System. The system will provide an interactive seat selection platform with robust concurrency controls to support high-volume ticket sales.

## 2. Purpose and Objectives
The purpose of this project is to develop a reliable event ticketing platform capable of managing concurrent seat holds without double-booking.
- Allow users to browse events and perform real-time, interactive seat selection.
- Prevent double-booking using temporary locking mechanisms during checkout.
- Process payment transactions securely and generate QR-code tickets upon successful booking.

## 3. Tasks and Scope
Core tasks:
- Requirement analysis and system architecture design.
- System development (Core API, concurrency controls using Redis, database implementation, UI, payment integration).
- Testing (load testing concurrency, unit testing) and bug fixing.

Out of scope:
- Hardware installation / on-site scanner hardware setup.
- Staff training.
- On-site maintenance.

## 4. Deliverables
- Requirements Specification Document
- Functional Event Ticketing and Seat Reservation System
- User Manual & API Documentation

## 5. Schedule

| Task / Project Phase | Est. Start Date | Est. End Date | Est. Hours Required |
|---|---|---|---|
| Requirements & Architecture Design | [Start Date] | [End Date] | [Hours Required] |
| Concurrency Engine & Core Development | [Start Date] | [End Date] | [Hours Required] |
| QA, Testing & Deployment | [Start Date] | [End Date] | [Hours Required] |

## 6. Location
All work related to this project will occur at BUBT Rupnagar Campus. Work will not be performed at other non-designated locations.

## 7. Budget, Pricing, and Payment Schedule
The project has a total budget of [Budget Amount], not to be exceeded. Rates per deliverable:

| Deliverable | Price |
|---|---|
| Requirements Specification Document | $0.00 |
| Functional Event Ticketing and Seat Reservation System | $0.00 |
| User Manual & API Documentation | $0.00 |

## 8. Resources
- Access to payment gateway sandbox / API keys
- Staff contacts for domain and workflow clarification
- Online meeting support

## 9. Special Terms and Conditions
All deliverables must be approved by the IT head before final project sign-off.

## 10. Signatures
| Authorized Representative 1 | Authorized Representative 2 |
|---|---|
| Oli Mahmud | Raihanul Islam |
| Date: ______________ | Date: ______________ |

---

# Part 2: Database Design with ER Diagram

PK = Primary Key, FK = Foreign Key, UK = Unique Key.

## 2.1 Tables, Keys, and Properties

### users
| Column | Key | Description |
|---|---|---|
| user_id | PK | Unique ID of each user |
| name | | Full name |
| email | UNIQUE | Login email, no duplicates |
| password_hash | | Encrypted password, never plain text |
| phone | | Contact number |
| role | | CUSTOMER, ORGANIZER, ADMIN, or STAFF |
| created_at | | Registration time |

### venues
| Column | Key | Description |
|---|---|---|
| venue_id | PK | Unique ID of the venue |
| name | | Venue name |
| address, city | | Location |
| capacity | | Total number of seats |

### events
| Column | Key | Description |
|---|---|---|
| event_id | PK | Unique ID of the event |
| organizer_id | FK users.user_id | The organizer who created the event |
| venue_id | FK venues.venue_id | Where the event takes place |
| title, description | | Event information |
| event_date, start_time | | When it happens |
| status | | DRAFT, PUBLISHED, CANCELLED, or COMPLETED |

### seats
The physical seat layout of a venue, defined once and reused for every event there.

| Column | Key | Description |
|---|---|---|
| seat_id | PK | Unique ID of the seat |
| venue_id | FK venues.venue_id | Venue the seat belongs to |
| section, row_label, seat_number | | Position, e.g. Section A, Row C, Seat 12 |
| seat_type | | REGULAR, VIP, etc. |

Constraint: UNIQUE (venue_id, section, row_label, seat_number).

### event_seats
The status and price of each seat for one specific event. This table is the heart of the concurrency control.

| Column | Key | Description |
|---|---|---|
| event_seat_id | PK | Unique ID |
| event_id | FK events.event_id | The event |
| seat_id | FK seats.seat_id | The physical seat |
| price | | Ticket price for this seat at this event |
| status | | AVAILABLE, HELD, or BOOKED |

Constraint: UNIQUE (event_id, seat_id), so the same seat cannot appear twice for one event.

### bookings
| Column | Key | Description |
|---|---|---|
| booking_id | PK | Unique ID of the booking |
| user_id | FK users.user_id | Customer who booked |
| event_id | FK events.event_id | Event booked |
| total_amount | | Sum of all seat prices |
| status | | PENDING, CONFIRMED, EXPIRED, or CANCELLED |
| created_at | | When checkout started |
| expires_at | | When the seat hold ends |

### booking_items
One row per seat in a booking.

| Column | Key | Description |
|---|---|---|
| booking_item_id | PK | Unique ID |
| booking_id | FK bookings.booking_id | Parent booking |
| event_seat_id | FK event_seats.event_seat_id | The seat reserved |
| price | | Price charged for this seat |

### payments
| Column | Key | Description |
|---|---|---|
| payment_id | PK | Unique ID |
| booking_id | FK bookings.booking_id | Booking being paid for |
| transaction_ref | UNIQUE | Reference from the payment gateway |
| amount, method | | Amount paid and payment method |
| status | | INITIATED, SUCCESS, or FAILED |
| paid_at | | Payment time |

### tickets
| Column | Key | Description |
|---|---|---|
| ticket_id | PK | Unique ID |
| booking_item_id | FK booking_items.booking_item_id (UNIQUE) | The seat this ticket is for |
| qr_code | UNIQUE | QR code value or token |
| status | | VALID, USED, or CANCELLED |
| issued_at, used_at | | Issue time and scan time |
| validated_by | FK users.user_id (nullable) | Staff member who scanned it |

## 2.2 Relationships

| Relationship | Type | Meaning |
|---|---|---|
| users → events | 1:N | One organizer creates many events |
| venues → events | 1:N | One venue hosts many events |
| venues → seats | 1:N | One venue has many seats |
| events ↔ seats | M:N | An event uses many seats, and a seat is reused in many events. Resolved by the event_seats table. |
| users → bookings | 1:N | One customer makes many bookings |
| events → bookings | 1:N | One event has many bookings |
| bookings → booking_items | 1:N | One booking contains many seats |
| event_seats → booking_items | 1:N over time, only one active | A seat can be re-booked only after a previous hold expired or was cancelled |
| bookings → payments | 1:N | One booking can have several payment attempts (failed, then success) |
| booking_items → tickets | 1:1 | Each booked seat gets exactly one ticket |
| users → tickets (validated_by) | 1:N | One staff member scans many tickets |

In short: users, venues → events → event_seats ← seats; and users + events → bookings → booking_items (linked to event_seats) → tickets, with bookings → payments.

## 2.3 Overall Workflow
1. **Setup:** An admin or organizer adds a venue and its seats. The organizer creates an event, and the system creates one event_seats row per seat with a price and status AVAILABLE.
2. **Browse:** A customer registers or logs in (users), browses events, and opens the seat map, which reads event_seats.status.
3. **Select seats:** The customer picks seats. The system tries to set a Redis lock on each seat (an atomic "set if not exists" with an expiry time). Only the first user succeeds, which prevents double-booking.
4. **Hold:** If the lock succeeds, event_seats.status becomes HELD, a bookings row is created as PENDING with expires_at, and one booking_items row is created per seat.
5. **Payment:** The customer pays through the gateway. A payments row is created as INITIATED, then updated to SUCCESS or FAILED.
6. **Payment succeeds:** bookings.status becomes CONFIRMED, event_seats.status becomes BOOKED, the Redis lock is released, and one tickets row with a unique QR code is created per seat. The customer gets a confirmation.
7. **Payment fails or time expires:** bookings.status becomes EXPIRED or CANCELLED, event_seats.status returns to AVAILABLE, and the seats become selectable again.
8. **Entry:** Staff scan the QR code. The system checks that the ticket is VALID, then marks it USED and records validated_by and used_at. A second scan of the same code is rejected.

**Why the keys matter:** FKs keep data consistent (you cannot create a booking for a user or event that does not exist). The UNIQUE constraint on (event_id, seat_id), plus the Redis lock, is the safety net against double-booking.

---

# Part 3: Lab 2, Software Development Approach Selection

## 1. Objective
To study various software development models and select the most suitable model for the project "Event Ticketing and Seat Reservation System".

## 2. Theory / Background
Software Development Life Cycle (SDLC) models define the sequence of stages in software engineering. Common models include Waterfall, Spiral, V-Model, Incremental, and Agile. Model selection depends on project nature, team size, requirement clarity, risk level, and timeline.

For this project, the SOW describes a web-based platform where users browse events, select seats interactively in real time, hold seats temporarily during checkout using Redis-based locking, pay securely, and receive QR-code tickets. The team has five members. The work is split into three phases: Requirements & Architecture Design, Concurrency Engine & Core Development, and QA, Testing & Deployment. The main technical risk is preventing double-booking under high concurrent load.

## 3. Selected Model and Justification

### 3.1 Selected Model: Agile (Scrum)
Agile (Scrum) is an iterative and incremental approach. Work is divided into short sprints of 1 to 2 weeks. Each sprint produces a working, tested increment. The team holds sprint planning at the start, short daily stand-ups, and a sprint review and retrospective at the end. A prioritized product backlog is maintained and refined throughout the project.

### 3.2 Reasons for selecting this approach
- **Risk-heavy core feature:** The seat-locking and concurrency engine is the riskiest part. Scrum lets the team build and load-test it in early sprints instead of discovering problems at the end.
- **Small team:** Five members can work well in a Scrum team with shared roles (Product Owner, Scrum Master, Developers).
- **Evolving details:** Payment gateway behavior, lock timeout duration, and seat-map UI details will become clearer once sandbox keys and staff feedback are available.
- **Incremental deliverables:** The three SOW deliverables map naturally to sprint outputs.
- **Client involvement:** The SOW provides staff contacts and online meeting support, which suits regular sprint reviews.
- **Approval gate:** Deliverables must be approved by the IT head. Frequent demos help get feedback early so final sign-off is smoother.

### 3.3 Why this approach is better than others

| Model | Why it fits less well |
|---|---|
| Waterfall | Requirements are fixed up front and testing comes last. A concurrency bug found at the end would be very costly to fix. |
| V-Model | Strong on verification, but rigid. It does not handle changing UI or payment integration details well. |
| Incremental | Good, but has less structure for continuous feedback and re-prioritization than Scrum. |
| Spiral | Strong risk analysis, but heavy on documentation and management effort for a five-member team with a limited budget. |

**Advantages of Agile (Scrum):**
- Working software is delivered early and often.
- Risks (concurrency, payment) are tackled early.
- Changes in requirements are easy to accommodate.
- Continuous testing improves quality.
- Progress is visible to the client at every sprint.

**Disadvantages of Agile (Scrum):**
- Needs active and regular client involvement.
- Scope can grow if the backlog is not controlled (the SOW has a not-to-exceed budget).
- Less detailed upfront documentation, so the team must still keep the SRS and API docs updated.
- Requires team discipline in meetings and estimation.

### 3.4 How the team and client benefit
**Development team:**
- Clear short-term goals in each sprint reduce confusion.
- Early load testing of the Redis locking mechanism reduces late-stage rework.
- Retrospectives help the team improve their process.
- Tasks can be shared fairly among the five members.

**Client:**
- Sees working features (event browsing, seat map, checkout) early.
- Can give feedback and reprioritize features during the project.
- Gets a more reliable system because testing happens in every sprint.
- Better transparency about progress, time, and budget, which helps with IT head approval.

### 3.5 Online tools used
Jira for the product backlog, sprint boards, task assignment and burndown charts. GitHub for version control and code review. Google Meet for online sprint reviews and stand-ups, matching the online meeting support listed in the SOW.

## 4. Conclusion
This lab gave a clear understanding of software development models and showed how to evaluate and select the right one for a real project. Agile (Scrum) was selected because the project has a high-risk concurrency component, a small team, and benefits from frequent client feedback and incremental delivery.

---

# Part 4: Lab 3, Software Requirements Specification (SRS)

## 1. Introduction

### 1.1 Purpose
This SRS outlines the functional and non-functional requirements of the "Event Ticketing and Seat Reservation System". It serves as a reference for developers and stakeholders throughout development.

### 1.2 Intended Users
- Event attendees (customers) who browse events, select seats, and buy tickets
- Event organizers who create and manage events and seat layouts
- System administrators who manage users, events, and system settings
- Entry staff who validate QR-code tickets
- The IT head, who approves the deliverables
- Developers, testers, and project team members

### 1.3 Scope
The system is a web-based platform that lets users browse events and select seats through an interactive, real-time seat map. When a user selects seats, the system temporarily locks them during checkout (using Redis) so no other user can book the same seat, preventing double-booking even under high traffic. Payments are processed securely through a payment gateway and a QR-code ticket is generated after a successful booking.

The project includes requirement analysis, architecture design, development of the core API, concurrency controls, database, user interface and payment integration, as well as load testing, unit testing, and bug fixing. It also includes a User Manual and API Documentation.

Out of scope: hardware installation or on-site scanner hardware setup, staff training, and on-site maintenance.

## 2. Overall Description

### 2.1 Product Perspective
A standalone web-based application hosted on a remote server, not part of a larger system. It uses a Redis in-memory store for temporary seat locks, a relational database for permanent data, and connects to an external payment gateway (sandbox during development).

### 2.2 Product Key Functions
- Register and log in for customers, organizers, and administrators
- Browse and search events
- View an interactive seat map with live seat status (available, held, booked)
- Select seats and temporarily lock them during checkout
- Automatically release locked seats when the hold time expires
- Pay securely through the payment gateway
- Generate and deliver QR-code tickets after successful payment
- View booking history and download tickets
- Organizers create events and define seat layouts and prices
- Administrators manage users, events, and bookings
- Staff validate tickets by scanning the QR code

### 2.3 Users and Characteristics
- **Admin:** Manages the overall system, users, events, and reports. Technically skilled.
- **Organizer:** Creates and manages events, seating layouts, and ticket prices. Moderate computer skills.
- **Customer:** Browses events, selects seats, pays, and views tickets. Basic computer skills.
- **Entry Staff:** Validates tickets using QR codes. Basic computer skills.

### 2.4 Operating Environment
- Web browser (Chrome, Firefox, Edge, Safari) on desktop and mobile devices
- Server-side platform (Node.js or Python) hosting the core API
- Redis server for concurrency control and seat locking
- Relational database server (MySQL or PostgreSQL)
- Payment gateway sandbox or live API
- Internet connectivity

### 2.5 Design and Implementation Constraints
- Internet must be available for the system to function
- Seat locking must use a temporary lock mechanism so a seat can never be sold twice
- Payment data must be handled securely through the gateway; the system must not store raw card details
- Data must be backed up periodically
- Compatible with all major browsers
- Development depends on payment gateway sandbox access and API keys
- All deliverables must be approved by the IT head before final sign-off
- Work is carried out at BUBT Rupnagar Campus within the project budget

## 3. Specific Requirements

### 3.1 Functional Requirements

| No | Description |
|---|---|
| FR1 | The system shall allow users to register and log in securely. |
| FR2 | The system shall allow users to browse and search the list of events. |
| FR3 | The system shall display event details such as date, time, venue, and ticket prices. |
| FR4 | The system shall display an interactive seat map showing the real-time status of each seat. |
| FR5 | The system shall allow a user to select one or more available seats. |
| FR6 | The system shall temporarily lock the selected seats for a fixed time during checkout. |
| FR7 | The system shall prevent any other user from selecting or booking a seat that is currently locked. |
| FR8 | The system shall automatically release locked seats if payment is not completed before the lock expires. |
| FR9 | The system shall process payments securely through the integrated payment gateway. |
| FR10 | The system shall confirm a booking only after successful payment. |
| FR11 | The system shall generate a unique QR-code ticket for each confirmed booking. |
| FR12 | The system shall allow users to view their booking history and download or view their tickets. |
| FR13 | The system shall allow organizers to create, edit, and cancel events and configure seat layouts and prices. |
| FR14 | The system shall allow administrators to manage users, events, and bookings. |
| FR15 | The system shall allow staff to validate a ticket by its QR code and mark it as used. |
| FR16 | The system shall send a booking confirmation to the user by email or on-screen notification. |

### 3.2 Non-Functional Requirements

| No | Description |
|---|---|
| NFR1 | The system shall respond to normal user actions within 2 seconds. |
| NFR2 | The system shall guarantee zero double-booking of a seat, even with many users selecting the same seat at the same time. |
| NFR3 | The system shall support high-volume concurrent users during ticket sales, validated by load testing. |
| NFR4 | The seat map shall update seat status in real time with minimal delay. |
| NFR5 | The system shall protect user data and transactions using encryption (HTTPS) and secure authentication. |
| NFR6 | The system shall be available at least 99% of the time during event sales periods. |
| NFR7 | The user interface shall be easy to use and work on desktop and mobile browsers. |
| NFR8 | The system shall be maintainable, with documented APIs and a modular code structure. |
| NFR9 | The system shall perform regular data backups so data can be recovered after a failure. |

### 3.3 Hardware and Software Requirements

**Hardware**
- Server: multi-core CPU, at least 8 GB RAM, and sufficient SSD storage for the application, database, and Redis
- Client devices: PC, laptop, tablet, or smartphone with a modern web browser
- Stable internet connection

**Software**
- Operating system: Linux server (for example Ubuntu)
- Back-end: Node.js or Python with a REST API framework
- Front-end: HTML, CSS, JavaScript (React or similar)
- Database: MySQL or PostgreSQL
- Cache and lock store: Redis
- Payment gateway sandbox and API keys
- Testing tools for load testing and unit testing
- Version control: Git and GitHub

## 4. Conclusion
This SRS describes the intended functionality and performance requirements of the "Event Ticketing and Seat Reservation System". It acts as a foundational guide for the development and testing phases.
