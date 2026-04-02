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
// VALIDATION CONTROL
// ─────────────────────────────────────────────
/**
 * NEED_STU_CREATE_VALIDATION: 
 * If true, strict validation is applied (as per default).
 * If false, validation is relaxed for administrative roles (Admin, Super Admin, Counsellor)
 * for student manual creation, requiring ONLY First Name and Email.
 */
// Use env variable if available, otherwise default to false
const envValue = import.meta.env.VITE_NEED_STU_CREATE_VALIDATION;
export const NEED_STU_CREATE_VALIDATION = envValue === undefined ? false : (envValue === 'true' || envValue === true);

// ─────────────────────────────────────────────
// Step 1 – Personal Information
// ─────────────────────────────────────────────
export const validateStudentStep1 = (data, userRole = 'AGENT') => {
    const errors = {};
    const normalizedRole = userRole?.toString().toUpperCase();
    const isAdminRole = ['ADMIN', 'SUPER_ADMIN', 'COUNSELLOR'].includes(normalizedRole);
    const isRelaxed = !NEED_STU_CREATE_VALIDATION && isAdminRole;

    if (!data.firstName?.trim()) {
        errors.firstName = 'First name is required';
    }

    const emailError = validateEmail(data.email);
    if (emailError) {
        errors.email = emailError;
    }

    // Relaxed Validation: Only First Name and Email are mandatory for Administrative roles
    if (isRelaxed) {
        return errors;
    }

    // Standard Validation for Agents / Students / Non-relaxed Admin
    if (!data.lastName?.trim()) errors.lastName = 'Last name is required';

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
export const validateStudentEdit = (data, userRole = 'AGENT') => {
    return {
        ...validateStudentStep1(data, userRole),
        ...validateStudentStep2(data),
        ...validateStudentStep3(data),
        ...validateStudentStep4(data),
    };
};
