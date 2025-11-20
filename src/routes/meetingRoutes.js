import express from 'express';
import {
    getAllMeetings,
    getMeetingById,
    createMeeting,
    updateMeeting,
    cancelMeeting,
    deleteMeeting,
    getMeetingStats,
    getUpcomingMeetings
} from '../controllers/meetingController.js';
import {
    getMeetingMembers,
    addMeetingMember,
    addMultipleMeetingMembers,
    getMeetingAttendance,
    bulkUpdateAttendance,
    markAllPresent,
    markAllAbsent
} from '../controllers/meetingMemberController.js';
import {
    getMeetingDocuments,
    addMeetingDocument,
    reorderDocuments,
    getDocumentStats
} from '../controllers/meetingDocumentController.js';
import { protect, authorize } from '../middleware/auth.js';
import { autoUpdateMeetingStatuses, checkMeetingModifiable } from '../middleware/meetingIntelligence.js';

const router = express.Router();

// All meeting routes require authentication
router.use(protect);

// Apply automatic status updates to all meeting routes
router.use(autoUpdateMeetingStatuses);

// Meeting statistics and special routes
router.get('/stats', getMeetingStats);
router.get('/upcoming', getUpcomingMeetings);

// Real-time intelligence routes
router.get('/active', async (req, res) => {
    try {
        const Meeting = (await import('../models/Meeting.js')).default;
        const activeMeetings = await Meeting.getActiveMeetings();
        
        res.status(200).json({
            success: true,
            data: activeMeetings.map(meeting => ({
                ...meeting.toObject(),
                intelligentStatus: meeting.getIntelligentStatus(),
                timeInfo: meeting.timeInfo,
                hasStarted: meeting.hasStarted(),
                hasEnded: meeting.hasEnded()
            })),
            total: activeMeetings.length,
            timestamp: new Date()
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Error fetching active meetings',
            error: error.message
        });
    }
});

router.get('/upcoming-soon', async (req, res) => {
    try {
        const { minutes = 60 } = req.query;
        const Meeting = (await import('../models/Meeting.js')).default;
        const meetings = await Meeting.getUpcomingMeetingsInMinutes(parseInt(minutes));
        
        res.status(200).json({
            success: true,
            data: meetings.map(meeting => ({
                ...meeting.toObject(),
                intelligentStatus: meeting.getIntelligentStatus(),
                timeInfo: meeting.timeInfo,
                hasStarted: meeting.hasStarted(),
                hasEnded: meeting.hasEnded()
            })),
            total: meetings.length,
            withinMinutes: parseInt(minutes),
            timestamp: new Date()
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Error fetching upcoming meetings',
            error: error.message
        });
    }
});

// Main meeting routes
router.route('/')
    .get(getAllMeetings)
    .post(authorize('Admin', 'Convener', 'Staff'), createMeeting);

router.route('/:id')
    .get(getMeetingById)
    .put(authorize('Admin', 'Convener', 'Staff'), checkMeetingModifiable, updateMeeting)
    .delete(authorize('Admin'), checkMeetingModifiable, deleteMeeting);

router.put('/:id/cancel', authorize('Admin', 'Convener', 'Staff'), cancelMeeting);

// Meeting members routes
router.route('/:meetingId/members')
    .get(getMeetingMembers)
    .post(authorize('Admin', 'Convener', 'Staff'), addMeetingMember);

router.post('/:meetingId/members/bulk', authorize('Admin', 'Convener', 'Staff'), addMultipleMeetingMembers);

// Attendance routes
router.get('/:meetingId/attendance', getMeetingAttendance);
router.put('/:meetingId/attendance/bulk', authorize('Admin', 'Convener', 'Staff'), bulkUpdateAttendance);
router.put('/:meetingId/attendance/mark-all-present', authorize('Admin', 'Convener', 'Staff'), markAllPresent);
router.put('/:meetingId/attendance/mark-all-absent', authorize('Admin', 'Convener', 'Staff'), markAllAbsent);

// Meeting documents routes
router.route('/:meetingId/documents')
    .get(getMeetingDocuments)
    .post(authorize('Admin', 'Convener', 'Staff'), addMeetingDocument);

router.put('/:meetingId/documents/reorder', authorize('Admin', 'Convener', 'Staff'), reorderDocuments);
router.get('/:meetingId/documents/stats', getDocumentStats);

export default router;
