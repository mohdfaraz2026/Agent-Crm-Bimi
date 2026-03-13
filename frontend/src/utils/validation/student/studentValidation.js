/**
 * Student Validation Utility
 * Centralized validation logic for both Admin Create Student and Edit Student forms.
 * Import prefix: ../../utils/validation/student/studentValidation
 *
 * Field convention matches CreateStudent.jsx / StudentDetails.jsx editData:
 *   firstName, lastName, email, mobile, dob, passport_number,
 *   passport_expiry, home_contact_number, etc.
 */

import { validateEmail, validateMobile, validateDate } from '../../validation';

// ─────────────────────────────────────────────
// Step 1 – Personal Information
// ─────────────────────────────────────────────
export const validateStudentStep1 = (data) => {
    const errors = {};

    if (!data.firstName?.trim()) errors.firstName = 'First name is required';
    if (!data.lastName?.trim()) errors.lastName = 'Last name is required';

    const emailError = validateEmail(data.email);
    if (emailError) errors.email = emailError;

    // Mobile: required + 10 digits
    const mobileError = validateMobile(data.mobile);
    if (mobileError) errors.mobile = mobileError;

    // Home contact number: numeric only (optional)
    if (data.home_contact_number && !/^\d+$/.test(data.home_contact_number.toString().trim())) {
        errors.home_contact_number = 'Home contact number must contain numbers only';
    }

    // Date of Birth: must be in the past
    if (data.dob) {
        const dobError = validateDate(data.dob, { past: true, label: 'Date of birth' });
        if (dobError) errors.dob = dobError;
    }

    // Passport Expiry: must be in the future
    if (data.passport_expiry) {
        const expiryError = validateDate(data.passport_expiry, { future: true, label: 'Passport expiry date' });
        if (expiryError) errors.passport_expiry = expiryError;
    }

    return errors;
};

// ─────────────────────────────────────────────
// Step 2 – Education
// ─────────────────────────────────────────────
export const validateStudentStep2 = (data) => {
    const errors = {};

    // Education fields are optional but grade average must be numeric if provided
    if (data.grade_average && isNaN(Number(data.grade_average))) {
        errors.grade_average = 'Grade average must be a number';
    }

    return errors;
};

// ─────────────────────────────────────────────
// Step 3 – Test Scores
// ─────────────────────────────────────────────
export const validateStudentStep3 = (data) => {
    const errors = {};
    const scoreFields = [
        { key: 'listening_score', label: 'Listening score' },
        { key: 'reading_score', label: 'Reading score' },
        { key: 'writing_score', label: 'Writing score' },
        { key: 'speaking_score', label: 'Speaking score' },
        { key: 'overall_score', label: 'Overall score' },
    ];

    scoreFields.forEach(({ key, label }) => {
        if (data[key] && isNaN(Number(data[key]))) {
            errors[key] = `${label} must be a number`;
        }
    });

    // Exam date: must be in the past if provided
    if (data.exam_date) {
        const examDateError = validateDate(data.exam_date, { past: true, label: 'Exam date' });
        if (examDateError) errors.exam_date = examDateError;
    }

    return errors;
};

// ─────────────────────────────────────────────
// Step 4 – Background (no required fields)
// ─────────────────────────────────────────────
export const validateStudentStep4 = (/* data */) => {
    // Visa refusal and study permit are Yes/No dropdowns, no validation needed
    return {};
};

// ─────────────────────────────────────────────
// Full validation (Edit Page – all fields at once)
// Uses the same editData alias keys as StudentDetails.jsx
// ─────────────────────────────────────────────
export const validateStudentEdit = (data) => {
    return {
        ...validateStudentStep1(data),
        ...validateStudentStep2(data),
        ...validateStudentStep3(data),
        ...validateStudentStep4(data),
    };
};
