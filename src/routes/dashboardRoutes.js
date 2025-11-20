import express from 'express';
import {
    getDashboardOverview,
    getMeetingAnalytics,
    getStaffPerformance,
    getMeetingTypeAnalytics,
    getRecentActivity
} from '../controllers/dashboardController.js';
import { protect } from '../middleware/auth.js';
import { autoUpdateMeetingStatuses } from '../middleware/meetingIntelligence.js';

const router = express.Router();

// All dashboard routes require authentication
router.use(protect);

// Apply automatic status updates to dashboard routes for real-time data
router.use(autoUpdateMeetingStatuses);

// Dashboard routes
router.get('/overview', getDashboardOverview);
router.get('/analytics', getMeetingAnalytics);
router.get('/staff-performance', getStaffPerformance);
router.get('/meeting-types', getMeetingTypeAnalytics);
router.get('/recent-activity', getRecentActivity);

// Real-time intelligence endpoint
router.get('/real-time-status', async (req, res) => {
    try {
        const Meeting = (await import('../models/Meeting.js')).default;
        
        // Update all statuses
        await Meeting.autoUpdateAllStatuses();
        
        // Get real-time stats
        const stats = await Meeting.getRealTimeStats();
        
        // Get active meetings
        const activeMeetings = await Meeting.getActiveMeetings();
        
        // Get upcoming in next 60 minutes
        const upcomingSoon = await Meeting.getUpcomingMeetingsInMinutes(60);
        
        // Get upcoming in next 15 minutes (critical)
        const upcomingCritical = await Meeting.getUpcomingMeetingsInMinutes(15);
        
        res.status(200).json({
            success: true,
            data: {
                stats,
                activeMeetings: activeMeetings.map(m => ({
                    id: m._id,
                    title: m.meetingTitle,
                    type: m.meetingTypeId?.meetingTypeName,
                    timeInfo: m.timeInfo,
                    status: m.status,
                    meetingDate: m.meetingDate,
                    meetingTime: m.meetingTime
                })),
                upcomingSoon: upcomingSoon.map(m => ({
                    id: m._id,
                    title: m.meetingTitle,
                    type: m.meetingTypeId?.meetingTypeName,
                    timeInfo: m.timeInfo,
                    status: m.status,
                    meetingDate: m.meetingDate,
                    meetingTime: m.meetingTime
                })),
                upcomingCritical: upcomingCritical.map(m => ({
                    id: m._id,
                    title: m.meetingTitle,
                    type: m.meetingTypeId?.meetingTypeName,
                    timeInfo: m.timeInfo,
                    status: m.status,
                    meetingDate: m.meetingDate,
                    meetingTime: m.meetingTime
                })),
                timestamp: new Date()
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Error fetching real-time status',
            error: error.message
        });
    }
});

export default router;





