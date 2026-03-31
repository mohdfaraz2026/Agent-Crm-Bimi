/**
 * Counsellor Validation Utility
 * Centralized validation logic for both Admin Create Counsellor and Public Counsellor Application forms.
 */

import { validateEmail, validateMobile } from '../../validation';

/**
 * Validates a specific step of the counsellor form
 * @param {number} step - Current step number
 * @param {Object} formData - Form data object
 * @param {Object} options - Options (e.g., isAdmin, isEmailVerified)
 * @returns {Object} - { isValid: boolean, newErrors: Object }
 */
export const validateCounsellorStep = (step, formData, options = {}) => {
    const { isAdmin = false, isEmailVerified = true } = options;
    const newErrors = {};

    if (step === 1) {
        const hasFullName = !!formData.fullName?.trim();
        const hasFirstLastName = !!formData.firstName?.trim() && !!formData.lastName?.trim();
        if (!hasFullName && !hasFirstLastName) {
            newErrors.fullName = "Full Name is required";
        }

        const emailError = validateEmail(formData.email);
        if (emailError) newErrors.email = emailError;

        const phoneError = validateMobile(formData.phone);
        if (phoneError) newErrors.phone = phoneError;

        if ('password' in formData) {
            if (!formData.password?.trim()) {
                newErrors.password = "Password is required";
            } else if (formData.password.length < 8) {
                newErrors.password = "Password must be at least 8 characters";
            }
        }

        if (!isAdmin && !isEmailVerified) newErrors.emailVerified = "Please verify your email";
    }

    if (step === 2) {
        if (!formData.companyName?.trim()) {
            newErrors.companyName = "Branch is required";
        }
    }

    return {
        isValid: Object.keys(newErrors).length === 0,
        newErrors
    };
};

/**
 * Validates file type and size
 * @param {string} fieldName - Name of the field
 * @param {File} file - File object
 * @returns {Object} - { isValid: boolean, error: string | null }
 */
export const validateCounsellorFile = (fieldName, file) => {
    if (!file) return { isValid: true, error: null };

    const isPhoto = ['agentPhoto', 'companyPhoto'].includes(fieldName);
    const allowedTypes = isPhoto
        ? ['image/jpeg', 'image/jpg', 'image/png']
        : ['application/pdf'];

    if (!allowedTypes.includes(file.type)) {
        const allowed = isPhoto ? 'JPG, JPEG, PNG' : 'PDF';
        return {
            isValid: false,
            error: `Invalid file type for ${fieldName.replace(/([A-Z])/g, ' $1').trim()}. Only ${allowed} files allowed.`
        };
    }

    const maxSize = isPhoto ? 2 * 1024 * 1024 : 5 * 1024 * 1024; // 2MB or 5MB
    if (file.size > maxSize) {
        const sizeLabel = isPhoto ? '2MB' : '5MB';
        return {
            isValid: false,
            error: `File size exceeds ${sizeLabel} limit for ${fieldName.replace(/([A-Z])/g, ' $1').trim()}`
        };
    }

    return { isValid: true, error: null };
};

/**
 * Validates counsellor profile fields during inline edit (Detail View).
 * Only checks fields that are actually present on a counsellor: fullName, email, phone.
 * @param {Object} data - counsellor edit data
 * @returns {Object} errors - { fieldName: errorMessage }
 */
export const validateCounsellorProfile = (data) => {
    const errors = {};

    if (!data.fullName?.trim()) {
        errors.fullName = 'Full name is required';
    }

    const emailError = validateEmail(data.email);
    if (emailError) errors.email = emailError;

    const phoneError = validateMobile(data.phone);
    if (phoneError) errors.phone = phoneError;

    return errors;
};
