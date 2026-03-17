# Mail Mega Menu Module: Detailed Plan

This document outlines the structure, features, and implementation roadmap for the **Mail Mega Menu** module.

---

## 🏗️ Module Structure

The "Mail" menu will be consolidated into a single Mega Menu in the sidebar with three specialized sub-sections:

### 1. Email Scheduler (Bulk Sender)
A high-performance management system for sending bulk emails to agents.
- **Filtering Options**:
    - Alphabetical (A-Z)
    - Unique ID (UID)
    - State (Dynamic selection)
- **Range-Based Selection**: 
    - Ability to select specific ranges (e.g., Send to agents 100-200).
    - Batch size management (Chunking).
- **Delivery Types**:
    - **Instant Send**: Immediate processing of the email queue.
    - **Scheduled Send**: Set specific Date & Time for delivery.
- **Efficiency**: Optimized batch processing to handle large numbers of recipients without server lag.

### 2. Mail Signature
A dedicated space to manage professional email identities.
- **Fields**: Name, Designation, Company, Phone, Email, Logo (Image Upload), and Social Links (LinkedIn, Facebook, etc.).
- **Rich Text Editor**: Integrated HTML/Rich Text editor for custom formatting.
- **Management**: 
    - Create, Edit, and Delete multiple signatures.
    - **Default Setting**: Ability to set one "Default Signature" which will be automatically appended to every outgoing email.

### 3. Smart Email Builder (New)
A dynamic template engine for personalized communication.
- **Dynamic Selection**: Select Country, University (via API), and Program Name to scope the template.
- **Advanced Code Editor**: Integration of **Monaco Editor** (VS Code engine) for writing clean HTML/Template code.
- **Placeholders/Variables**: 
    - Support for dynamic variables like `{{student_name}}`, `{{university_name}}`, `{{program_name}}`, etc.
    - Runtime injection of data into templates.
- **Save & Reuse**: Robust database storage for templates so they can be reused across different campaigns.

---

## 🛠️ Implementation Strategy

### Backend (Node.js/Mongoose)
1. **Signature Model**: Store user-specific signatures with default flags.
2. **Template Model**: Store Smart Builder templates with placeholder metadata.
3. **Scheduler Enhancement**: Update the existing scheduler logic to support:
    - Merging Templates with Signatures.
    - Resolving placeholders at the time of delivery.

### Frontend (React/Vite)
1. **Sidebar Refactor**: Group all mail links under a "Mail" dropdown.
2. **Signature UI**: Create a management dashboard with a Live Preview.
3. **Builder UI**: Integrate `@monaco-editor/react`. Add a side panel for variable injection.
4. **Scheduler Integration**: Update `AdminEmailSender.jsx` to select from saved templates and signatures.

---

## ✅ Integration Goal
The system must ensure that a template created in the **Smart Builder** can be seamlessly selected in the **Email Scheduler**, and the sender's **Default Signature** is automatically added before the mail is sent.
