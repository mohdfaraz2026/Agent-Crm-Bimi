const Setting = require('../models/Setting');
const AuditService = require('../services/auditService');
const fs = require('fs');
const path = require('path');

const PUBLIC_ASSET_SETTING_KEYS = new Set(['logo_light', 'logo_dark', 'site_favicon']);

const normalizePublicAssetUrl = (key, value) => {
    if (!PUBLIC_ASSET_SETTING_KEYS.has(key) || typeof value !== 'string') {
        return value;
    }

    const marker = '/uploads/settings/';
    const markerIndex = value.indexOf(marker);
    if (markerIndex === -1) {
        return value;
    }

    return value.slice(markerIndex);
};

/**
 * Helper to delete a file from uploads/settings based on its URL/path
 */
const deleteExistingFile = (fileUrl) => {
    if (!fileUrl || typeof fileUrl !== 'string') return;

    try {
        // Extract filename from URL (e.g., /uploads/settings/logo.png or http://domain.com/uploads/settings/logo.png)
        const parts = fileUrl.split('/uploads/settings/');
        if (parts.length < 2) return;

        const filename = parts[1];
        const filePath = path.join(process.cwd(), 'uploads/settings', filename);

        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
            console.log(`Deleted old settings file: ${filePath}`);
        }
    } catch (err) {
        console.error('Error deleting old settings file:', err);
    }
};

class SettingsController {
    // Get all settings, optionally grouped
    static async getSettings(req, res) {
        try {
            const settings = await Setting.find().sort({ group: 1, key: 1 });

            // Group settings by their 'group' field for easier frontend consumption
            const groupedSettings = settings.reduce((acc, setting) => {
                // Filter out sensitive keys from public response
                if (setting.key.includes('password') || setting.key.includes('secret') || setting.key.includes('token')) {
                    return acc;
                }

                if (!acc[setting.group]) {
                    acc[setting.group] = {};
                }
                // Parse value based on type
                let value = setting.value;
                if (setting.type === 'boolean') {
                    value = setting.value === 'true';
                } else if (setting.type === 'number') {
                    value = Number(setting.value);
                } else if (setting.type === 'json') {
                    try {
                        value = JSON.parse(setting.value);
                    } catch (e) {
                        value = setting.value;
                    }
                }

                value = normalizePublicAssetUrl(setting.key, value);

                acc[setting.group][setting.key] = value;
                return acc;
            }, {});

            // also return the raw list for metadata if needed
            res.json({
                success: true,
                data: groupedSettings,
                meta: settings
            });
        } catch (error) {
            console.error('Error fetching settings:', error);
            res.status(500).json({ success: false, message: 'Failed to fetch settings' });
        }
    }

    // Update or create a setting (Upsert)
    static async upsertSetting(req, res) {
        try {
            const { key, value, group = 'general', type = 'string', description } = req.body;

            if (!key) {
                return res.status(400).json({ success: false, message: 'Key is required' });
            }

            // Handle file deletion if it's a logo/favicon and the value changed
            if (['logo_light', 'logo_dark', 'site_favicon'].includes(key)) {
                const existing = await Setting.findOne({ key });
                if (existing && existing.value && existing.value !== String(value)) {
                    deleteExistingFile(existing.value);
                }
            }

            const oldSetting = await Setting.findOne({ key });

            // Upsert setting
            const setting = await Setting.findOneAndUpdate(
                { key },
                { value, group, type, description: description || (oldSetting ? oldSetting.description : null) },
                { new: true, upsert: true, runValidators: true }
            );

            // Log audit event
            if (oldSetting) {
                await AuditService.logUpdate(
                    req.user,
                    'Setting',
                    setting._id,
                    oldSetting.toJSON(),
                    setting.toJSON(),
                    req,
                    `System setting '${key}' updated by ${req.user.name || req.user.email}`
                );
            } else {
                await AuditService.logCreate(
                    req.user,
                    'Setting',
                    setting._id,
                    setting.toJSON(),
                    req,
                    `System setting '${key}' created by ${req.user.name || req.user.email}`
                );
            }

            res.json({ success: true, data: setting });
        } catch (error) {
            console.error('Error upserting setting:', error);
            res.status(500).json({ success: false, message: 'Failed to upsert setting' });
        }
    }

    // Bulk update settings
    static async bulkUpdateSettings(req, res) {
        try {
            let { settings } = req.body;

            if (!settings) {
                return res.status(400).json({ success: false, message: 'Settings are required' });
            }

            // If settings is a flat object, convert it to an array of { key, value }
            if (typeof settings === 'object' && !Array.isArray(settings)) {
                settings = Object.entries(settings).map(([key, value]) => ({
                    key,
                    value: typeof value === 'object' ? JSON.stringify(value) : String(value)
                }));
            }

            if (!Array.isArray(settings)) {
                return res.status(400).json({ success: false, message: 'Settings must be an array or an object' });
            }

            // Use Promise.all for concurrent updates
            const updatePromises = settings.map(async ({ key, value, group, type, description }) => {
                if (!key) return Promise.resolve(null);

                const existing = await Setting.findOne({ key });
                
                const updateData = { value: String(value) };
                if (group) updateData.group = group;
                if (type) updateData.type = type;
                if (description) updateData.description = description;

                const setting = await Setting.findOneAndUpdate(
                    { key },
                    updateData,
                    { new: true, upsert: true, runValidators: true }
                );

                // Log audit event
                if (existing) {
                    await AuditService.logUpdate(
                        req.user,
                        'Setting',
                        setting._id,
                        existing.toJSON(),
                        setting.toJSON(),
                        req,
                        `System setting '${key}' updated via bulk update by ${req.user.name || req.user.email}`
                    );
                } else {
                    await AuditService.logCreate(
                        req.user,
                        'Setting',
                        setting._id,
                        setting.toJSON(),
                        req,
                        `System setting '${key}' created via bulk update by ${req.user.name || req.user.email}`
                    );
                }

                return setting;
            });

            const updatedSettings = await Promise.all(updatePromises);

            res.json({ success: true, data: updatedSettings.filter(Boolean) });
        } catch (error) {
            console.error('Error bulk updating settings:', error);
            res.status(500).json({ success: false, message: 'Failed to bulk update settings' });
        }
    }

    // Delete a setting
    static async deleteSetting(req, res) {
        try {
            const { key } = req.params;

            const existing = await Setting.findOne({ key });
            if (existing && ['logo_light', 'logo_dark', 'site_favicon'].includes(key)) {
                deleteExistingFile(existing.value);
            }

            const result = await Setting.findOneAndDelete({ key });

            if (!result) {
                return res.status(404).json({ success: false, message: 'Setting not found' });
            }

            // Log audit event
            await AuditService.logDelete(
                req.user,
                'Setting',
                result._id,
                result.toJSON(),
                req,
                `System setting '${key}' deleted by ${req.user.name || req.user.email}`
            );

            res.json({ success: true, message: 'Setting deleted successfully' });
        } catch (error) {
            console.error('Error deleting setting:', error);
            res.status(500).json({ success: false, message: 'Failed to delete setting' });
        }
    }

    // Alias for bulkUpdateSettings (for backward compatibility with routes)
    static updateSettings = SettingsController.bulkUpdateSettings;
}

module.exports = SettingsController;
