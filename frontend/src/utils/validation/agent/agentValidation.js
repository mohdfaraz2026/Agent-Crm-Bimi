/**
 * Agent Validation Utility
 * Centralized validation logic for both Admin Create Agent and Public Partner Application forms.
 */

import { validateEmail, validateMobile, validateRequired } from '../../validation';

/**
 * Validates a specific step of the agent form
 * @param {number} step - Current step number
 * @param {Object} formData - Form data object
 * @param {Object} options - Options (e.g., isAdmin, isEmailVerified)
 * @returns {Object} - { isValid: boolean, newErrors: Object }
 */
export const validateAgentStep = (step, formData, options = {}) => {
    const { isAdmin = false, isEmailVerified = true } = options;
    const newErrors = {};

    if (step === 1) {
        const emailError = validateEmail(formData.email);
        if (emailError) newErrors.email = emailError;

        if (!formData.source) newErrors.source = "Agent Source is required";

        if (!isAdmin) {
            if (!formData.firstName) newErrors.firstName = "First Name is required";
            if (!formData.lastName) newErrors.lastName = "Last Name is required";

            const phoneError = validateMobile(formData.phone);
            if (phoneError) newErrors.phone = phoneError;

            if (!formData.qualification) newErrors.qualification = "Qualification is required";
            if (!formData.designation) newErrors.designation = "Designation is required";
            if (!formData.experience) newErrors.experience = "Experience is required";

            if (!isEmailVerified) newErrors.emailVerified = "Please verify your email";
        }
    }

    if (step === 2) {
        if (!isAdmin) {
            if (!formData.companyName) newErrors.companyName = "Company Name is required";
            if (!formData.companyType) newErrors.companyType = "Company Type is required";
            if (!formData.registrationNumber) newErrors.registrationNumber = "Registration Number is required";
            if (!formData.website) newErrors.website = "Website is required";

            const currentYear = new Date().getFullYear();
            const yearStr = formData.establishedYear?.toString() || '';
            const year = parseInt(yearStr);
            if (!yearStr) {
                newErrors.establishedYear = "Year Established is required";
            } else if (!/^\d{4}$/.test(yearStr) || year > currentYear || year < 1900) {
                newErrors.establishedYear = "Enter a valid 4-digit year between 1900 and " + currentYear;
            }

            if (!formData.address) newErrors.address = "Address is required";
            if (!formData.city) newErrors.city = "City is required";
            if (!formData.state) newErrors.state = "State is required";

            if (!formData.pincode) {
                newErrors.pincode = "PIN Code is required";
            } else if (!/^\d{6}$/.test(formData.pincode)) {
                newErrors.pincode = "PIN Code must be exactly 6 digits";
            }
        } else if (formData.pincode && !/^\d{6}$/.test(formData.pincode)) {
            newErrors.pincode = "PIN Code must be exactly 6 digits";
        }
    }

    if (step === 3) {
        if (!isAdmin) {
            if (!formData.specialization || formData.specialization.length === 0) {
                newErrors.specialization = "Select at least one specialization";
            }
            if (!formData.servicesOffered || formData.servicesOffered.length === 0) {
                newErrors.servicesOffered = "Select at least one service";
            }
            if (!formData.currentStudents) newErrors.currentStudents = "Student Base is required";
            if (!formData.teamSize) newErrors.teamSize = "Team Size is required";
        }
    }

    if (step === 4) {
        if (!isAdmin) {
            if (!formData.partnershipType) newErrors.partnershipType = "Partnership Type is required";
            if (!formData.expectedStudents) newErrors.expectedStudents = "Students Target is required";
            if (!formData.whyPartner) newErrors.whyPartner = "This field is required";
        }
    }

    if (step === 5) {
        // Documents are optional for Admin, but required for Public Form
        if (!isAdmin) {
            if (!formData.documents.idProof) newErrors.idProof = "ID Proof is required";
            if (!formData.documents.companyLicence) newErrors.companyLicence = "Company Licence is required";
            if (!formData.documents.agentPhoto) newErrors.agentPhoto = "Agent Photo is required";
            if (!formData.documents.companyPhoto) newErrors.companyPhoto = "Company Photo is required";
        }
    }

    if (step === 6) {
        if (!isAdmin) {
            if (!formData.termsAccepted) newErrors.termsAccepted = "You must accept the terms";
            if (!formData.dataConsent) newErrors.dataConsent = "You must provide data consent";
        }
    }

    return {
        isValid: Object.keys(newErrors).length === 0,
        newErrors
    };
};

/**
 * Validates the short registration form
 * @param {Object} formData - Form data object
 * @param {boolean} isEmailVerified - Whether email is verified
 * @returns {Object} - { isValid: boolean, newErrors: Object }
 */
export const validateShortAgentRegistration = (formData, isEmailVerified) => {
    const newErrors = {};

    if (!formData.firstName) newErrors.firstName = "First Name is required";
    if (!formData.lastName) newErrors.lastName = "Last Name is required";

    const emailError = validateEmail(formData.email);
    if (emailError) newErrors.email = emailError;

    const phoneError = validateMobile(formData.phone);
    if (phoneError) newErrors.phone = phoneError;

    if (!formData.companyName) newErrors.companyName = "Company Name is required";
    if (!formData.city) newErrors.city = "City is required";
    if (!formData.state) newErrors.state = "State is required";

    if (!formData.pincode) {
        newErrors.pincode = "PIN Code is required";
    } else if (!/^\d{6}$/.test(formData.pincode)) {
        newErrors.pincode = "PIN Code must be exactly 6 digits";
    }

    if (!isEmailVerified) newErrors.emailVerified = "Please verify your email";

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
export const validateAgentFile = (fieldName, file) => {
    if (!file) return { isValid: true, error: null };

    const isPhoto = ['agentPhoto', 'companyPhoto'].includes(fieldName);
    const allowedTypes = isPhoto
        ? ['image/jpeg', 'image/jpg', 'image/png']
        : ['application/pdf', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv'];

    if (!allowedTypes.includes(file.type)) {
        const allowed = isPhoto ? 'JPG, JPEG, PNG' : 'PDF, Excel, CSV';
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
