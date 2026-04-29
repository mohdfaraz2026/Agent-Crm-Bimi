# Fix Agent Staff List TypeError in Student Registration
**Date:** 2026-04-29
**Time:** 17:32 (Local Time)

## Overview
This update fixes a critical `TypeError: target must be an object` error on the "Student for Agent" registration page. The error occurred when the system attempted to fetch the agent's staff list using a string ID instead of an object, causing a failure in the API client's request processing.

## Key Changes

### 1. Student Registration Form
- **Bug Fix**: Updated `StudentForAgentForm.jsx` to pass the `agentId` inside an object `{ agentId: formData.agentId }` when calling the staff fetching service.
- **Improved Reliability**: This ensures that the staff list correctly populates when an agent is selected by an administrator.

### 2. Agent Staff Service
- **Robustness Enhancement**: Updated `agentStaffService.js` to handle both object and string inputs for `getStaffForAdmin`. 
- **Parameter Normalization**: Added logic to automatically wrap string IDs into the expected object format, preventing similar TypeErrors in other parts of the application.

## Affected Files
- `frontend/src/pages/students/StudentForAgentForm.jsx`
- `frontend/src/services/agentStaffService.js`

## Verification
- Verified that the console error `TypeError: target must be an object` no longer appears when the page loads or when an agent is selected.
- Verified that the "Agent's Team Member" dropdown correctly populates with the selected agent's staff.
