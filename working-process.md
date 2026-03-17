# CRM Working Process: Core Configurations

This document explains the core configuration toggles for the CRM. These are critical when replicating the project for different clients or use cases.

---

## 1. University Mode Toggle (Single vs Multi)

This toggle controls whether university programs and brochures must be manually assigned to agents or are available automatically.

### Configuration
- **Backend (`/backend/.env`)**: 
    - `MULTIPLE_UNIVERSITY=true`: Multiple university mode (Manual assignment required).
    - `MULTIPLE_UNIVERSITY=false`: Single university mode (Automatic access for all agents).
- **Frontend (`/frontend/.env`)**:
    - `VITE_MULTIPLE_UNIVERSITY=true/false`: Must match the backend setting to adjust UI filters and views.

### Logic Summary
If set to **false** (Single Mode), the backend bypasses all assignment checks:
```javascript
// Reference Logic in BrochureController.js
const isMultipleUniv = process.env.MULTIPLE_UNIVERSITY === undefined || 
                      process.env.MULTIPLE_UNIVERSITY.toString().trim().toLowerCase() !== 'false';

if (isMultipleUniv && (req.userRole === 'AGENT' || req.userRole === 'AGENT_STAFF')) {
    const agentId = req.userRole === 'AGENT' ? req.userId : req.user.agent_id;
    const assignedUPs = await AgentUniversityAssignment.find({ agentId }).distinct('universityId');
    query._id = { $in: assignedUPs };
}
```

| Feature | Multiple (True) | Single (False) |
| :--- | :--- | :--- |
| **Assignment** | Required (Admin must assign) | Automatic (All agents see all) |
| **UP Filtering** | Based on Agent ID | Universal Access |

---

## 2. External API Integration (Search & Apply)

This is a separate feature that controls whether the CRM fetches data from the **Education Malaysia** external API.

### Configuration
- **Frontend (`/frontend/.env`)**:
    - `VITE_ENABLE_EXTERNAL_API=true`: The CRM will fetch and display global university data from the external API in search results and application forms.
    - `VITE_ENABLE_EXTERNAL_API=false`: **Blocks all external data.** Only universities and programs present in your local database will be searchable and available for student applications.

### Key Difference
- **University Mode** controls **Permission/Access** to your own data.
- **External API** controls **Data Sourcing** (whether to show third-party global data or stay local-only).

---

## How to Apply Changes
1.  Open the relevant `.env` file (Backend or Frontend).
2.  Change the variable value.
3.  **Restart the server** (Backend & Frontend) for changes to take effect.
