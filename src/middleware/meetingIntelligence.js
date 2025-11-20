import Meeting from '../models/Meeting.js';

/**
 * Middleware to ensure real-time meeting status updates
 * Automatically updates meeting statuses before processing any meeting-related request
 */
export const autoUpdateMeetingStatuses = async (req, res, next) => {
    try {
        // Only update for meeting-related routes
        if (req.path.includes('/meetings') || req.path.includes('/dashboard')) {
            await Meeting.autoUpdateAllStatuses();
        }
        next();
    } catch (error) {
        // Don't block the request if status update fails
        console.error('[Intelligence Middleware] Error updating statuses:', error.message);
        next();
    }
};

/**
 * Middleware to enrich meeting data with intelligent fields
 * Adds real-time calculated fields to meeting responses
 */
export const enrichMeetingData = (meeting) => {
    if (!meeting) return null;
    
    const meetingObj = meeting.toObject ? meeting.toObject() : meeting;
    
    // Add intelligent status
    if (meeting.getIntelligentStatus) {
        meetingObj.intelligentStatus = meeting.getIntelligentStatus();
    }
    
    // Add time information
    if (meeting.timeInfo) {
        meetingObj.timeInfo = meeting.timeInfo;
    }
    
    // Add meeting date/time
    if (meeting.getMeetingDateTime) {
        meetingObj.meetingDateTime = meeting.getMeetingDateTime();
    }
    
    // Add end time
    if (meeting.meetingEndTime) {
        meetingObj.meetingEndTime = meeting.meetingEndTime;
    }
    
    // Add status flags
    if (meeting.hasStarted) {
        meetingObj.hasStarted = meeting.hasStarted();
    }
    
    if (meeting.hasEnded) {
        meetingObj.hasEnded = meeting.hasEnded();
    }
    
    // Add visual indicators
    const now = new Date();
    const meetingDateTime = meeting.getMeetingDateTime ? meeting.getMeetingDateTime() : new Date(meeting.meetingDate);
    const diffMinutes = Math.floor((meetingDateTime - now) / 60000);
    
    meetingObj.isUpcomingSoon = diffMinutes > 0 && diffMinutes <= 60;
    meetingObj.isStartingSoon = diffMinutes > 0 && diffMinutes <= 15;
    meetingObj.isCritical = diffMinutes > 0 && diffMinutes <= 5;
    
    return meetingObj;
};

/**
 * Middleware to enrich array of meetings with intelligent data
 */
export const enrichMeetingArray = (meetings) => {
    if (!Array.isArray(meetings)) return [];
    return meetings.map(meeting => enrichMeetingData(meeting));
};

/**
 * Middleware to check if meeting can be modified based on its status
 */
export const checkMeetingModifiable = async (req, res, next) => {
    try {
        const meetingId = req.params.id || req.body.meetingId;
        
        if (!meetingId) {
            return next();
        }
        
        const meeting = await Meeting.findById(meetingId);
        
        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: 'Meeting not found'
            });
        }
        
        // Update status first
        await meeting.autoUpdateStatus();
        
        // Check if meeting is completed (allow DELETE but not PUT)
        if (meeting.status === 'Completed' && req.method === 'PUT') {
            return res.status(400).json({
                success: false,
                message: 'Cannot modify a completed meeting',
                currentStatus: meeting.status,
                intelligentStatus: meeting.getIntelligentStatus()
            });
        }
        
        // Check if meeting is in progress
        if (meeting.status === 'InProgress' && req.method === 'DELETE') {
            return res.status(400).json({
                success: false,
                message: 'Cannot delete a meeting that is currently in progress',
                currentStatus: meeting.status
            });
        }
        
        // Attach meeting to request for use in controller
        req.meeting = meeting;
        next();
    } catch (error) {
        console.error('[Check Modifiable] Error:', error.message);
        next();
    }
};

/**
 * Get real-time meeting statistics
 */
export const getRealTimeMeetingStats = async () => {
    try {
        // Update all statuses first
        await Meeting.autoUpdateAllStatuses();
        
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        
        const [
            totalMeetings,
            scheduledMeetings,
            inProgressMeetings,
            completedMeetings,
            cancelledMeetings,
            todaysMeetings,
            upcomingToday
        ] = await Promise.all([
            Meeting.countDocuments(),
            Meeting.countDocuments({ status: 'Scheduled' }),
            Meeting.countDocuments({ status: 'InProgress' }),
            Meeting.countDocuments({ status: 'Completed' }),
            Meeting.countDocuments({ status: 'Cancelled' }),
            Meeting.countDocuments({ meetingDate: { $gte: today } }),
            Meeting.countDocuments({ 
                status: 'Scheduled',
                meetingDate: { $gte: today, $lte: new Date(today.getTime() + 86400000) }
            })
        ]);
        
        return {
            total: totalMeetings,
            scheduled: scheduledMeetings,
            inProgress: inProgressMeetings,
            completed: completedMeetings,
            cancelled: cancelledMeetings,
            today: todaysMeetings,
            upcomingToday,
            lastUpdated: new Date()
        };
    } catch (error) {
        console.error('[Real-time Stats] Error:', error.message);
        throw error;
    }
};

export default {
    autoUpdateMeetingStatuses,
    enrichMeetingData,
    enrichMeetingArray,
    checkMeetingModifiable,
    getRealTimeMeetingStats
};
