import cron from 'node-cron';
import Meeting from '../models/Meeting.js';

/**
 * Schedule automatic meeting status updates
 * Runs every minute for real-time status synchronization
 */
export const scheduleMeetingStatusUpdates = () => {
    // Run every minute for real-time updates: '* * * * *'
    const task = cron.schedule('* * * * *', async () => {
        try {
            const updatedCount = await Meeting.autoUpdateAllStatuses();
            if (updatedCount > 0) {
                const timestamp = new Date().toLocaleTimeString();
                console.log(`[${timestamp}] [Scheduler] Auto-updated ${updatedCount} meeting(s) status`);
            }
        } catch (error) {
            console.error('[Scheduler] Error updating meeting statuses:', error.message);
        }
    });

    console.log('[Scheduler] Real-time status auto-update scheduled (every minute)');
    return task;
};

/**
 * Schedule real-time status monitoring for active meetings
 * Runs every 30 seconds to monitor in-progress meetings
 */
export const scheduleActiveMeetingMonitor = () => {
    const task = cron.schedule('*/30 * * * * *', async () => {
        try {
            const now = new Date();
            const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            
            // Find meetings that should be in progress or recently completed
            const activeMeetings = await Meeting.find({
                status: { $in: ['Scheduled', 'InProgress'] },
                meetingDate: { $gte: today, $lte: now }
            });

            let statusChanges = 0;
            for (const meeting of activeMeetings) {
                const oldStatus = meeting.status;
                await meeting.autoUpdateStatus();
                if (meeting.status !== oldStatus) {
                    statusChanges++;
                    console.log(`[Monitor] Meeting "${meeting.meetingTitle}" status: ${oldStatus} → ${meeting.status}`);
                }
            }
        } catch (error) {
            console.error('[Monitor] Error in active meeting monitor:', error.message);
        }
    });

    console.log('[Scheduler] Active meeting monitor scheduled (every 30 seconds)');
    return task;
};

/**
 * Schedule cleanup of old completed meetings
 * Runs daily at midnight
 */
export const scheduleOldMeetingCleanup = () => {
    // Run daily at midnight: '0 0 * * *'
    const task = cron.schedule('0 0 * * *', async () => {
        try {
            console.log('[Scheduler] Running old meeting cleanup...');
            
            // Optional: Archive or clean up meetings older than 6 months
            const sixMonthsAgo = new Date();
            sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
            
            const oldMeetings = await Meeting.countDocuments({
                meetingDate: { $lt: sixMonthsAgo },
                status: 'Completed'
            });
            
            console.log(`[Scheduler] Found ${oldMeetings} old completed meetings`);
            // Add archival logic here if needed
        } catch (error) {
            console.error('[Scheduler] Error in cleanup task:', error.message);
        }
    });

    console.log('[Scheduler] Old meeting cleanup scheduled (daily at midnight)');
    return task;
};

/**
 * Schedule reminder notifications for upcoming meetings
 * Runs every hour to check for meetings starting soon
 */
export const scheduleMeetingReminders = () => {
    // Run every hour: '0 * * * *'
    const task = cron.schedule('0 * * * *', async () => {
        try {
            console.log('[Scheduler] Checking for upcoming meetings...');
            
            const now = new Date();
            const oneHourLater = new Date(now.getTime() + 60 * 60 * 1000);
            
            // Find meetings starting in the next hour
            const upcomingMeetings = await Meeting.find({
                meetingDate: {
                    $gte: now,
                    $lte: oneHourLater
                },
                status: 'Scheduled'
            }).populate('meetingTypeId', 'meetingTypeName');
            
            if (upcomingMeetings.length > 0) {
                console.log(`[Scheduler] Found ${upcomingMeetings.length} meeting(s) starting within the next hour`);
                
                // Here you can add email/notification logic
                for (const meeting of upcomingMeetings) {
                    const timeInfo = meeting.timeInfo;
                    console.log(`  - ${meeting.meetingTitle} at ${meeting.meetingTime} (${timeInfo.message})`);
                }
            }
        } catch (error) {
            console.error('[Scheduler] Error checking upcoming meetings:', error.message);
        }
    });

    console.log('[Scheduler] Meeting reminders scheduled (every hour)');
    return task;
};

/**
 * Initialize all schedulers
 */
export const initializeSchedulers = () => {
    console.log('[Scheduler] Initializing intelligent meeting schedulers...');
    console.log('='.repeat(60));
    
    const statusUpdateTask = scheduleMeetingStatusUpdates();
    const monitorTask = scheduleActiveMeetingMonitor();
    const cleanupTask = scheduleOldMeetingCleanup();
    const reminderTask = scheduleMeetingReminders();
    
    console.log('='.repeat(60));
    console.log('[Scheduler] All schedulers initialized successfully');
    console.log('[Scheduler] Real-time intelligence system is now active');
    
    // Run initial status update
    Meeting.autoUpdateAllStatuses()
        .then(count => {
            if (count > 0) {
                console.log(`[Scheduler] Initial sync: Updated ${count} meeting(s)`);
            }
        })
        .catch(err => console.error('[Scheduler] Initial sync error:', err.message));
    
    return {
        statusUpdateTask,
        monitorTask,
        cleanupTask,
        reminderTask
    };
};

/**
 * Stop all schedulers (for graceful shutdown)
 */
export const stopAllSchedulers = (tasks) => {
    console.log('[Scheduler] Stopping all schedulers...');
    
    if (tasks) {
        Object.values(tasks).forEach(task => {
            if (task && task.stop) {
                task.stop();
            }
        });
    }
    
    console.log('[Scheduler] All schedulers stopped');
};

export default {
    initializeSchedulers,
    stopAllSchedulers,
    scheduleMeetingStatusUpdates,
    scheduleActiveMeetingMonitor,
    scheduleOldMeetingCleanup,
    scheduleMeetingReminders
};
