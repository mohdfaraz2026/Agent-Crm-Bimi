# Agent Password Reset Workflow & UI Refinement

## Description
Implemented a secure, unique password reset flow for agents with a UI that matches the standardized "Add Student" modal pattern.

## Changes

### Backend
- **agentController.js**: Added `generateResetToken` to create unique, SHA-256 hashed reset tokens for agents.
- **agentRoutes.js**: Exposed the new endpoint to administrators.

### Frontend
- **agentService.js**: Added `generateResetToken` API integration.
- **AgentDetailView.jsx**:
    - Implemented a dual-action "Reset Password" modal (Reset Manually & Share Link).
    - Refined the modal design to match the `StudentList.jsx` pattern (footer action buttons).
    - Added secure link generation and clipboard copying.
- **ResetPassword.jsx**:
    - Enhanced to display the target email and user role badge when accessed via a shared link.

### Dashboard & Form Updates
- **dashboardController.js**: Added `isDeleted: { $ne: true }` filters to ensure trashed entities are excluded from counts.
- **StudentForAgentForm.jsx**: Relaxed required validations for faster registration.

### Files Included in Changes:
- `frontend/src/pages/agents/AgentDetailView.jsx`
- `frontend/src/pages/auth/ResetPassword.jsx`
- `backend/src/controllers/agentController.js`
- `backend/src/routes/agentRoutes.js`
- `frontend/src/services/agentService.js`
