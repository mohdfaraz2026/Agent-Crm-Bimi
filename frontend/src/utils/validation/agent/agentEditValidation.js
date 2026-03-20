/**
 * Agent Edit Validation
 * Centralized validation logic for agent profile details
 */

import { validateEmail, validateMobile } from '../../validation';

export const validateAgentStep1 = (data, options = {}) => {
    const { isAdmin = false } = options;
    const errors = {};

    if (!isAdmin) {
        if (!data.firstName?.trim()) errors.firstName = 'First name is required';
        if (!data.lastName?.trim()) errors.lastName = 'Last name is required';
    }

    if (data.email?.trim() || !isAdmin) {
        const emailError = validateEmail(data.email);
        if (emailError) errors.email = emailError;
    }

    if (data.phone?.trim() || !isAdmin) {
        const phoneError = validateMobile(data.phone);
        if (phoneError) errors.phone = phoneError;
    }

    if (!isAdmin) {
        if (!data.qualification?.trim()) errors.qualification = 'Qualification is required';
        if (!data.designation?.trim()) errors.designation = 'Designation is required';
        if (!data.experience) errors.experience = 'Experience level is required';
    }

    return errors;
};

export const validateAgentStep2 = (data, options = {}) => {
    const { isAdmin = false } = options;
    const errors = {};
    const currentYear = new Date().getFullYear();

    if (!isAdmin) {
        if (!data.companyName?.trim()) errors.companyName = 'Company name is required';
        if (!data.companyType) errors.companyType = 'Company type is required';
    }

    if (data.establishedYear || !isAdmin) {
        const year = parseInt(data.establishedYear);
        if (!year || year < 1900 || year > currentYear) {
            errors.establishedYear = `Year must be between 1900 and ${currentYear}`;
        }
    }

    if (!isAdmin) {
        if (!data.address?.trim()) errors.address = 'Address is required';
        if (!data.city?.trim()) errors.city = 'City is required';
        if (!data.state) errors.state = 'State is required';
    }

    if (data.pincode || !isAdmin) {
        if (!data.pincode || !/^\d{6}$/.test(data.pincode)) {
            errors.pincode = 'Valid 6-digit PIN code is required';
        }
    }

    return errors;
};

export const validateAgentStep3 = (data, options = {}) => {
    const { isAdmin = false } = options;
    const errors = {};

    if (!isAdmin) {
        if (!data.specialization || data.specialization.length === 0) {
            errors.specialization = 'Select at least one specialization';
        }

        if (!data.servicesOffered || data.servicesOffered.length === 0) {
            errors.servicesOffered = 'Select at least one service';
        }

        if (!data.currentStudents) errors.currentStudents = 'Student base range is required';
        if (!data.teamSize) errors.teamSize = 'Team size is required';
    }

    return errors;
};

export const validateAgentStep4 = (data, options = {}) => {
    const { isAdmin = false } = options;
    const errors = {};

    if (!isAdmin) {
        if (!data.partnershipType) errors.partnershipType = 'Partnership type is required';
        if (!data.expectedStudents) errors.expectedStudents = 'Target students range is required';
        if (!data.whyPartner?.trim()) errors.whyPartner = 'Please provide reasoning for partnership';
    }

    return errors;
};

export const validateFullAgent = (data, options = {}) => {
    return {
        ...validateAgentStep1(data, options),
        ...validateAgentStep2(data, options),
        ...validateAgentStep3(data, options),
        ...validateAgentStep4(data, options)
    };
};
