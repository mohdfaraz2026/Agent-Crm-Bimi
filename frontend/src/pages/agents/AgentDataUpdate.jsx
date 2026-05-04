import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Select from 'react-select';
import { Save, AlertTriangle, Database, ArrowLeft, CheckCircle } from 'lucide-react';
import agentService from '../../services/agentService';
import { useToast } from '../../components/ui/toast';
import PageHeader from '../../components/layout/PageHeader';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "../../components/ui/alert-dialog";

const AgentDataUpdate = () => {
    const [field, setField] = useState('country');
    const [uniqueValues, setUniqueValues] = useState([]);
    const [selectedValues, setSelectedValues] = useState([]);
    const [newValue, setNewValue] = useState('');
    const [valueMode, setValueMode] = useState('custom'); // 'custom' | 'existing'
    const [selectedExistingValue, setSelectedExistingValue] = useState(null);
    const [fetchingValues, setFetchingValues] = useState(false);
    const [recordCount, setRecordCount] = useState(0);
    const [showConfirm, setShowConfirm] = useState(false);
    const [isUpdating, setIsUpdating] = useState(false);

    const navigate = useNavigate();
    const toast = useToast();

    const fieldOptions = [
        { value: 'country', label: 'Country' },
        { value: 'state', label: 'State' },
        { value: 'city', label: 'City' },
        { value: 'source', label: 'Source' },
    ];

    useEffect(() => {
        fetchUniqueValues();
    }, [field]);

    useEffect(() => {
        if (selectedValues.length > 0) {
            updateRecordCount();
        } else {
            setRecordCount(0);
        }
    }, [selectedValues, field]);

    useEffect(() => {
        if (field !== 'source') {
            setValueMode('custom');
            setSelectedExistingValue(null);
        }
    }, [field]);

    const fetchUniqueValues = async () => {
        try {
            setFetchingValues(true);
            const response = await agentService.getBulkUniqueValues(field);
            if (response.success) {
                const options = response.data.map(val => ({
                    value: val,
                    label: val || '(Empty/Blank)'
                }));
                setUniqueValues(options);
            }
            setSelectedValues([]);
        } catch (error) {
            toast.error('Failed to fetch unique values');
            console.error(error);
        } finally {
            setFetchingValues(false);
        }
    };

    const updateRecordCount = async () => {
        try {
            const values = selectedValues.map(v => v.value);
            const response = await agentService.getBulkUpdateCount(field, values);
            if (response.success) {
                setRecordCount(response.data.count);
            }
        } catch (error) {
            console.error('Error fetching count:', error);
        }
    };

    const handleValuesChange = (selected) => {
        setSelectedValues(selected || []);
    };

    const getFinalValue = () => {
        if (field === 'source' && valueMode === 'existing') return selectedExistingValue?.value || '';
        return newValue.trim();
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        
        if (!selectedValues.length) {
            toast.warning('Please select at least one value to replace');
            return;
        }
        
        if (field === 'source' && valueMode === 'existing') {
            if (!selectedExistingValue) {
                toast.warning('Please select a value to replace with');
                return;
            }
        } else {
            if (!newValue.trim()) {
                toast.warning('Please enter a new value');
                return;
            }
        }

        setShowConfirm(true);
    };

    const executeUpdate = async () => {
        try {
            setIsUpdating(true);
            const data = {
                field,
                oldValues: selectedValues.map(v => v.value),
                newValue: getFinalValue()
            };
            
            const response = await agentService.bulkUpdateAgentData(data);
            
            if (response.success) {
                toast.success(`Successfully updated ${response.data.modifiedCount} records`);
                setNewValue('');
                setSelectedValues([]);
                setSelectedExistingValue(null);
                setValueMode('custom');
                fetchUniqueValues();
            }
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to update records');
            console.error(error);
        } finally {
            setIsUpdating(false);
            setShowConfirm(false);
        }
    };

    const customSelectStyles = {
        control: (base) => ({
            ...base,
            borderRadius: '0.5rem',
            borderColor: '#e5e7eb',
            '&:hover': {
                borderColor: '#3b82f6'
            }
        })
    };

    const breadcrumbs = [
        { label: 'Dashboard', link: '/dashboard' },
        { label: 'Agents', link: '/agents' },
        { label: 'Update Data' }
    ];

    return (
        <div className="container mx-auto px-4 pb-8">
            <PageHeader 
                title="Bulk Data Reconciliation" 
                subtitle="Consolidate and standardise agent profile fields in bulk"
                breadcrumbs={breadcrumbs}
            />

            <div className="card w-full">
                <div className="card-header flex items-center gap-2">
                    <Database size={18} className="text-gray-400" />
                    <h3 className="text-lg font-semibold">Update Configuration</h3>
                </div>

                <div className="card-body">
                    <form onSubmit={handleSubmit} className="space-y-6">
                        {/* Step 1: Select Field */}
                        <div className="space-y-3">
                            <label className="form-label font-bold text-gray-700">1. Select Column to Standardise</label>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                {fieldOptions.map((opt) => (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() => setField(opt.value)}
                                        className={`px-3 py-2.5 rounded-md text-xs sm:text-sm font-semibold border transition-all ${
                                            field === opt.value
                                                ? 'bg-primary-600 text-white border-primary-600 shadow-md'
                                                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Step 2: Select Old Values */}
                        <div className="space-y-3">
                            <label className="form-label font-bold text-gray-700">2. Select Values to Replace</label>
                            <Select
                                isMulti
                                options={uniqueValues}
                                value={selectedValues}
                                onChange={handleValuesChange}
                                isLoading={fetchingValues}
                                placeholder={`Select existing ${field}s...`}
                                styles={customSelectStyles}
                                menuPortalTarget={document.body}
                                menuPosition="fixed"
                                className="text-sm"
                            />
                            {selectedValues.length > 0 && (
                                <p className="text-sm text-green-600 font-bold flex items-center gap-1 bg-green-50 px-3 py-2 rounded-lg border border-green-100 w-fit">
                                    <CheckCircle size={14} />
                                    {recordCount} records will be updated.
                                </p>
                            )}
                        </div>

                        {/* Step 3: New Value */}
                        <div className="space-y-3">
                            <label className="form-label font-bold text-gray-700">3. Enter Standardised Value</label>

                            {/* Tabs are only available for source field */}
                            {field === 'source' && (
                                <div className="flex border border-gray-200 rounded-lg overflow-hidden w-fit">
                                    <button
                                        type="button"
                                        onClick={() => setValueMode('custom')}
                                        className={`px-4 py-2 text-sm font-semibold transition-all ${
                                            valueMode === 'custom'
                                                ? 'bg-primary-600 text-white'
                                                : 'bg-white text-gray-600 hover:bg-gray-50'
                                        }`}
                                    >
                                        Custom Value
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setValueMode('existing')}
                                        className={`px-4 py-2 text-sm font-semibold border-l border-gray-200 transition-all ${
                                            valueMode === 'existing'
                                                ? 'bg-primary-600 text-white'
                                                : 'bg-white text-gray-600 hover:bg-gray-50'
                                        }`}
                                    >
                                        Change to Existing Value
                                    </button>
                                </div>
                            )}

                            {(field !== 'source' || valueMode === 'custom') && (
                                <input
                                    type="text"
                                    value={newValue}
                                    onChange={(e) => setNewValue(e.target.value)}
                                    placeholder={`Enter correct ${field} name...`}
                                    className="form-input text-sm py-2.5"
                                />
                            )}

                            {field === 'source' && valueMode === 'existing' && (
                                <div className="space-y-2">
                                    <Select
                                        options={uniqueValues}
                                        value={selectedExistingValue}
                                        onChange={(sel) => setSelectedExistingValue(sel)}
                                        isLoading={fetchingValues}
                                        placeholder={`Select existing ${field} to merge into...`}
                                        styles={customSelectStyles}
                                        menuPortalTarget={document.body}
                                        menuPosition="fixed"
                                        className="text-sm"
                                        isClearable
                                    />
                                    {selectedExistingValue && (
                                        <p className="text-xs text-indigo-700 bg-indigo-50 px-3 py-2 rounded border border-indigo-100">
                                            Selected values will be replaced with: <strong>{selectedExistingValue.label}</strong>
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Actions */}
                        <div className="pt-6 flex flex-col-reverse sm:flex-row justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => navigate('/agents')}
                                className="btn btn-outline w-full sm:w-auto justify-center"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={
                                    !selectedValues.length ||
                                    (field === 'source' && valueMode === 'existing' ? !selectedExistingValue : !newValue.trim()) ||
                                    isUpdating
                                }
                                className="btn btn-primary w-full sm:w-auto justify-center"
                            >
                                {isUpdating ? 'Updating...' : 'Save Changes'}
                                <Save size={18} className="ml-2" />
                            </button>
                        </div>
                    </form>
                </div>
            </div>

            {/* Info Message */}
            <div className="mt-8 w-full bg-blue-50 border border-blue-100 p-5 rounded-xl flex items-start gap-4 shadow-sm">
                <div className="bg-blue-100 p-2 rounded-lg text-blue-600">
                    <AlertTriangle size={20} />
                </div>
                <div className="text-sm text-blue-800 leading-relaxed">
                    <strong className="block mb-1">Safety Notice</strong>
                    This action will update all selected values to the new value across all agent records. This process is irreversible once confirmed. Mixed-case variations (e.g., UP and up) will be handled as selected.
                </div>
            </div>

            {/* Confirmation Dialog */}
            <AlertDialog open={showConfirm} onOpenChange={setShowConfirm}>
                <AlertDialogContent className="sm:max-w-md rounded-lg">
                    <AlertDialogHeader>
                        <AlertDialogTitle>Confirm Data Update</AlertDialogTitle>
                        <AlertDialogDescription>
                            <div className="space-y-4 pt-2">
                                <p className="text-gray-600">
                                    You are updating <span className="font-bold text-gray-900">{recordCount}</span> agent records.
                                </p>
                                
                                <div className="grid grid-cols-2 gap-4 py-3 border-y border-gray-100 items-start">
                                    <div className="space-y-1">
                                        <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">Before</span>
                                        <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto">
                                            {selectedValues.map(v => (
                                                <span key={v.value} className="bg-gray-100 text-gray-700 px-2 py-0.5 rounded text-xs font-medium border border-gray-200">
                                                    {v.label}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="space-y-1">
                                        <span className="text-[10px] uppercase font-bold text-indigo-500 tracking-wider">After</span>
                                        <div className="bg-indigo-50 text-indigo-700 px-2 py-1 rounded text-sm font-bold border border-indigo-100 break-words">
                                            {getFinalValue()}
                                        </div>
                                    </div>
                                </div>

                                <p className="text-xs text-amber-600 font-medium bg-amber-50 p-2 rounded border border-amber-100 flex items-center gap-2">
                                    <AlertTriangle size={14} />
                                    This action is permanent and cannot be undone.
                                </p>
                            </div>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-6 gap-2">
                        <AlertDialogCancel className="rounded-md border-gray-200 font-medium">Cancel</AlertDialogCancel>
                        <AlertDialogAction 
                            onClick={executeUpdate} 
                            className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-md px-6 font-bold"
                        >
                            Confirm & Save
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default AgentDataUpdate;
