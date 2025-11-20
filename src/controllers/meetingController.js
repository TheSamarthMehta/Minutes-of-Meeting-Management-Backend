import Meeting from '../models/Meeting.js';
import MeetingMember from '../models/MeetingMember.js';
import MeetingDocument from '../models/MeetingDocument.js';

// @desc    Get all meetings with pagination
// @route   GET /api/meetings
// @access  Private
export const getAllMeetings = async (req, res) => {
    try {
        // Auto-update meeting statuses before fetching
        await Meeting.autoUpdateAllStatuses();

        const { 
            page = 1, 
            limit = 10, 
            search = '', 
            status = '', 
            meetingTypeId = '',
            startDate = '',
            endDate = '',
            sortBy = 'meetingDate',
            sortOrder = 'desc'
        } = req.query;
        
        let query = {};

        // Search by title, description, or location
        if (search) {
            query.$or = [
                { meetingTitle: { $regex: search, $options: 'i' } },
                { meetingDescription: { $regex: search, $options: 'i' } },
                { meetingLocation: { $regex: search, $options: 'i' } }
            ];
        }

        // Filter by status
        if (status) {
            query.status = status;
        }

        // Filter by meeting type
        if (meetingTypeId) {
            query.meetingTypeId = meetingTypeId;
        }

        // Filter by date range
        if (startDate || endDate) {
            query.meetingDate = {};
            if (startDate) query.meetingDate.$gte = new Date(startDate);
            if (endDate) query.meetingDate.$lte = new Date(endDate);
        }

        // Calculate pagination
        const pageNum = parseInt(page);
        const limitNum = parseInt(limit);
        const skip = (pageNum - 1) * limitNum;

        // Build sort object
        const sortOptions = {};
        sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

        // Execute query with pagination
        const [meetings, total] = await Promise.all([
            Meeting.find(query)
                .populate('meetingTypeId', 'meetingTypeName')
                .sort(sortOptions)
                .skip(skip)
                .limit(limitNum),
            Meeting.countDocuments(query)
        ]);

        // Add intelligent status and time info to each meeting
        const enrichedMeetings = meetings.map(meeting => {
            const meetingObj = meeting.toObject();
            meetingObj.intelligentStatus = meeting.getIntelligentStatus();
            meetingObj.timeInfo = meeting.timeInfo;
            meetingObj.hasStarted = meeting.hasStarted();
            meetingObj.hasEnded = meeting.hasEnded();
            return meetingObj;
        });

        // Calculate pagination info
        const totalPages = Math.ceil(total / limitNum);
        const hasNextPage = pageNum < totalPages;
        const hasPrevPage = pageNum > 1;

        res.status(200).json({
            success: true,
            data: enrichedMeetings,
            pagination: {
                total,
                page: pageNum,
                limit: limitNum,
                totalPages,
                hasNextPage,
                hasPrevPage
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Error fetching meetings',
            error: error.message
        });
    }
};

// @desc    Get single meeting by ID
// @route   GET /api/meetings/:id
// @access  Private
export const getMeetingById = async (req, res) => {
    try {
        const meeting = await Meeting.findById(req.params.id)
            .populate('meetingTypeId', 'meetingTypeName remarks')
            .populate({
                path: 'members',
                populate: { path: 'staffId', select: 'staffName emailAddress mobileNo' }
            })
            .populate({
                path: 'documents',
                options: { sort: { sequence: 1 } }
            });

        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: 'Meeting not found'
            });
        }

        // Auto-update status
        await meeting.autoUpdateStatus();

        // Enrich with intelligent data
        const meetingObj = meeting.toObject();
        meetingObj.intelligentStatus = meeting.getIntelligentStatus();
        meetingObj.timeInfo = meeting.timeInfo;
        meetingObj.hasStarted = meeting.hasStarted();
        meetingObj.hasEnded = meeting.hasEnded();

        res.status(200).json({
            success: true,
            data: meetingObj
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Error fetching meeting',
            error: error.message
        });
    }
};

// @desc    Create new meeting
// @route   POST /api/meetings
// @access  Private
export const createMeeting = async (req, res) => {
    try {
        const {
            meetingDate,
            meetingTime,
            meetingTypeId,
            meetingTitle,
            meetingDescription,
            duration,
            location,
            agenda,
            documentPath,
            remarks,
            status
        } = req.body;

        // Validation
        if (!meetingTitle || !meetingDate || !meetingTime || !meetingTypeId) {
            return res.status(400).json({
                success: false,
                message: 'Missing required fields: meetingTitle, meetingDate, meetingTime, and meetingTypeId are required'
            });
        }

        // Create meeting with all fields
        const meeting = await Meeting.create({
            meetingDate,
            meetingTime,
            meetingTypeId,
            meetingTitle,
            meetingDescription: meetingDescription || '',
            duration: duration || 60,
            location: location || '',
            agenda: agenda || '',
            documentPath: documentPath || '',
            remarks: remarks || '',
            status: status || 'Scheduled'
        });

        const populatedMeeting = await Meeting.findById(meeting._id)
            .populate('meetingTypeId', 'meetingTypeName');

        res.status(201).json({
            success: true,
            message: 'Meeting created successfully',
            data: populatedMeeting
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: 'Error creating meeting',
            error: error.message
        });
    }
};

// @desc    Update meeting
// @route   PUT /api/meetings/:id
// @access  Private
export const updateMeeting = async (req, res) => {
    try {
        const {
            meetingDate,
            meetingTime,
            meetingTypeId,
            meetingTitle,
            meetingDescription,
            duration,
            location,
            agenda,
            documentPath,
            remarks,
            status
        } = req.body;

        const updateData = {
            meetingDate,
            meetingTime,
            meetingTypeId,
            meetingTitle,
            meetingDescription,
            duration,
            location,
            agenda,
            documentPath,
            remarks,
            status
        };

        // Remove undefined values
        Object.keys(updateData).forEach(key => 
            updateData[key] === undefined && delete updateData[key]
        );

        const meeting = await Meeting.findByIdAndUpdate(
            req.params.id,
            updateData,
            { new: true, runValidators: true }
        ).populate('meetingTypeId', 'meetingTypeName');

        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: 'Meeting not found'
            });
        }

        res.status(200).json({
            success: true,
            message: 'Meeting updated successfully',
            data: meeting
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: 'Error updating meeting',
            error: error.message
        });
    }
};

// @desc    Cancel meeting
// @route   PUT /api/meetings/:id/cancel
// @access  Private
export const cancelMeeting = async (req, res) => {
    try {
        const { cancellationReason } = req.body;

        const meeting = await Meeting.findById(req.params.id);

        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: 'Meeting not found'
            });
        }

        if (meeting.status === 'Cancelled') {
            return res.status(400).json({
                success: false,
                message: 'Meeting is already cancelled'
            });
        }

        if (meeting.status === 'Completed') {
            return res.status(400).json({
                success: false,
                message: 'Cannot cancel a completed meeting'
            });
        }

        await meeting.cancelMeeting(cancellationReason);

        res.status(200).json({
            success: true,
            message: 'Meeting cancelled successfully',
            data: meeting
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: 'Error cancelling meeting',
            error: error.message
        });
    }
};

// @desc    Delete meeting
// @route   DELETE /api/meetings/:id
// @access  Private/Admin
export const deleteMeeting = async (req, res) => {
    try {
        const meeting = await Meeting.findById(req.params.id);

        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: 'Meeting not found'
            });
        }

        // Delete associated members and documents
        await MeetingMember.deleteMany({ meetingId: req.params.id });
        await MeetingDocument.deleteMany({ meetingId: req.params.id });
        
        // Delete the meeting
        await meeting.deleteOne();

        res.status(200).json({
            success: true,
            message: 'Meeting and associated data deleted successfully',
            data: {}
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Error deleting meeting',
            error: error.message
        });
    }
};

// @desc    Get meeting statistics
// @route   GET /api/meetings/stats
// @access  Private
export const getMeetingStats = async (req, res) => {
    try {
        // Get real-time stats using intelligent method
        const stats = await Meeting.getRealTimeStats();
        
        // Get active meetings
        const activeMeetings = await Meeting.getActiveMeetings();
        
        // Get upcoming meetings in next hour
        const upcomingSoon = await Meeting.getUpcomingMeetingsInMinutes(60);

        res.status(200).json({
            success: true,
            data: {
                ...stats,
                activeMeetingsCount: activeMeetings.length,
                upcomingSoonCount: upcomingSoon.length,
                activeMeetings: activeMeetings.slice(0, 5).map(m => ({
                    id: m._id,
                    title: m.meetingTitle,
                    type: m.meetingTypeId?.meetingTypeName,
                    timeInfo: m.timeInfo
                })),
                upcomingSoon: upcomingSoon.slice(0, 5).map(m => ({
                    id: m._id,
                    title: m.meetingTitle,
                    type: m.meetingTypeId?.meetingTypeName,
                    timeInfo: m.timeInfo
                }))
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Error fetching meeting statistics',
            error: error.message
        });
    }
};

// @desc    Get upcoming meetings
// @route   GET /api/meetings/upcoming
// @access  Private
export const getUpcomingMeetings = async (req, res) => {
    try {
        const { limit = 5 } = req.query;

        const meetings = await Meeting.find({
            status: 'Scheduled',
            meetingDate: { $gte: new Date() }
        })
            .populate('meetingTypeId', 'meetingTypeName')
            .sort({ meetingDate: 1, meetingTime: 1 })
            .limit(limit * 1);

        res.status(200).json({
            success: true,
            data: meetings,
            total: meetings.length
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Error fetching upcoming meetings',
            error: error.message
        });
    }
};
