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
        if (!formData.firstName) newErrors.firstName = "First Name is required";
        if (!formData.lastName) newErrors.lastName = "Last Name is required";

        const emailError = validateEmail(formData.email);
        if (emailError) newErrors.email = emailError;

        const phoneError = validateMobile(formData.phone);
        if (phoneError) newErrors.phone = phoneError;

        if (!formData.qualification) newErrors.qualification = "Qualification is required";
        if (!formData.designation) newErrors.designation = "Designation is required";
        if (!formData.experience) newErrors.experience = "Experience is required";

        if (!isAdmin && !isEmailVerified) newErrors.emailVerified = "Please verify your email";
    }

    if (step === 2) {
        // For counsellors, company details might be optional or different, 
        // but user asked for "same copy paste", so we keep it for now.
        // Actually, many counsellors are individuals, but we'll stick to the model.
        if (!formData.companyName) newErrors.companyName = "Organization Name is required";
        if (!formData.companyType) newErrors.companyType = "Organization Type is required";

        const currentYear = new Date().getFullYear();
        const yearStr = formData.establishedYear?.toString() || '';
        const year = parseInt(yearStr);
        if (yearStr && (!/^\d{4}$/.test(yearStr) || year > currentYear || year < 1900)) {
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
    }

    if (step === 3) {
        if (!formData.specialization || formData.specialization.length === 0) {
            newErrors.specialization = "Select at least one specialization";
        }
        if (!formData.servicesOffered || formData.servicesOffered.length === 0) {
            newErrors.servicesOffered = "Select at least one service";
        }
        if (!formData.currentStudents) newErrors.currentStudents = "Current Student Base is required";
        if (!formData.teamSize) newErrors.teamSize = "Team Size is required";
    }

    if (step === 4) {
        if (!formData.partnershipType) newErrors.partnershipType = "Collaboration Type is required";
        if (!formData.expectedStudents) newErrors.expectedStudents = "Expected Student Count is required";
        if (!formData.whyPartner) newErrors.whyPartner = "This field is required";
    }

    if (step === 5) {
        // Documents are optional for Admin, but required for Public Form
        if (!isAdmin) {
            if (!formData.documents.idProof) newErrors.idProof = "ID Proof is required";
            if (!formData.documents.companyLicence) newErrors.companyLicence = "Certification/Licence is required";
            if (!formData.documents.agentPhoto) newErrors.agentPhoto = "Passport Photo is required";
            if (!formData.documents.companyPhoto) newErrors.companyPhoto = "Office/Identity Photo is required";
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
