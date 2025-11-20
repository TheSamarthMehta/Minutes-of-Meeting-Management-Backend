import mongoose from 'mongoose';

const meetingSchema = new mongoose.Schema({
    meetingDate: {
        type: Date,
        required: [true, 'Meeting date is required']
    },
    meetingTime: {
        type: String,
        required: [true, 'Meeting time is required']
    },
    meetingTypeId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'MeetingType',
        required: [true, 'Meeting type is required']
    },
    meetingTitle: {
        type: String,
        required: [true, 'Meeting title is required'],
        trim: true,
        maxlength: [500, 'Meeting title cannot exceed 500 characters']
    },
    meetingDescription: {
        type: String,
        maxlength: [2500, 'Meeting description cannot exceed 2500 characters']
    },
    duration: {
        type: Number,
        default: 60,
        min: [1, 'Duration must be at least 1 minute'],
        max: [1440, 'Duration cannot exceed 24 hours']
    },
    location: {
        type: String,
        maxlength: [250, 'Location cannot exceed 250 characters']
    },
    agenda: {
        type: String,
        maxlength: [5000, 'Agenda cannot exceed 5000 characters']
    },
    documentPath: {
        type: String,
        maxlength: [250, 'Document path cannot exceed 250 characters']
    },
    remarks: {
        type: String,
        maxlength: [500, 'Remarks cannot exceed 500 characters']
    },
    cancellationDateTime: {
        type: Date,
        default: null
    },
    cancellationReason: {
        type: String,
        maxlength: [500, 'Cancellation reason cannot exceed 500 characters']
    },
    status: {
        type: String,
        enum: ['Scheduled', 'InProgress', 'Completed', 'Cancelled'],
        default: 'Scheduled'
    }
}, {
    timestamps: { 
        createdAt: 'created', 
        updatedAt: 'modified' 
    }, // Match database schema field names
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// Indexes for better query performance
meetingSchema.index({ meetingDate: -1 });
meetingSchema.index({ meetingTypeId: 1 });
meetingSchema.index({ status: 1 });
meetingSchema.index({ meetingDate: -1, status: 1 });

// Virtual for getting meeting members
meetingSchema.virtual('members', {
    ref: 'MeetingMember',
    localField: '_id',
    foreignField: 'meetingId'
});

// Virtual for getting meeting documents
meetingSchema.virtual('documents', {
    ref: 'MeetingDocument',
    localField: '_id',
    foreignField: 'meetingId'
});

// Method to check if meeting is cancelled
meetingSchema.methods.isCancelled = function() {
    return this.status === 'Cancelled' && this.cancellationDateTime !== null;
};

// Method to cancel meeting
meetingSchema.methods.cancelMeeting = function(reason) {
    this.status = 'Cancelled';
    this.cancellationDateTime = new Date();
    this.cancellationReason = reason;
    return this.save();
};

// Method to get intelligent status based on current time
meetingSchema.methods.getIntelligentStatus = function() {
    // If manually cancelled or completed, respect that
    if (this.status === 'Cancelled' || this.status === 'Completed') {
        return this.status;
    }

    const now = new Date();
    const meetingDateTime = this.getMeetingDateTime();
    const meetingEndTime = new Date(meetingDateTime.getTime() + this.duration * 60000);

    // If meeting time has passed (including duration)
    if (now > meetingEndTime) {
        return 'Completed';
    }
    // If currently within meeting time
    else if (now >= meetingDateTime && now <= meetingEndTime) {
        return 'InProgress';
    }
    // Future meeting
    else {
        return 'Scheduled';
    }
};

// Method to get meeting date-time as Date object
meetingSchema.methods.getMeetingDateTime = function() {
    const date = new Date(this.meetingDate);
    const [hours, minutes] = this.meetingTime.split(':');
    date.setHours(parseInt(hours), parseInt(minutes), 0, 0);
    return date;
};

// Method to check if meeting has started
meetingSchema.methods.hasStarted = function() {
    const now = new Date();
    const meetingDateTime = this.getMeetingDateTime();
    return now >= meetingDateTime;
};

// Method to check if meeting has ended
meetingSchema.methods.hasEnded = function() {
    const now = new Date();
    const meetingDateTime = this.getMeetingDateTime();
    const meetingEndTime = new Date(meetingDateTime.getTime() + this.duration * 60000);
    return now > meetingEndTime;
};

// Method to auto-update status based on time
meetingSchema.methods.autoUpdateStatus = async function() {
    // Don't auto-update if manually cancelled
    if (this.status === 'Cancelled') {
        return this;
    }

    const intelligentStatus = this.getIntelligentStatus();
    
    // Only update if status should change
    if (this.status !== intelligentStatus && intelligentStatus !== 'Scheduled') {
        this.status = intelligentStatus;
        await this.save();
    }
    
    return this;
};

// Static method to auto-update all meeting statuses
meetingSchema.statics.autoUpdateAllStatuses = async function() {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    // Find meetings that are not cancelled and are today or in the past
    const meetings = await this.find({
        status: { $ne: 'Cancelled' },
        meetingDate: { $lte: now }
    });

    const updates = [];
    
    for (const meeting of meetings) {
        const intelligentStatus = meeting.getIntelligentStatus();
        
        // Update if status should change
        if (meeting.status !== intelligentStatus && intelligentStatus !== 'Scheduled') {
            updates.push(
                this.updateOne(
                    { _id: meeting._id },
                    { $set: { status: intelligentStatus, modified: new Date() } }
                )
            );
        }
    }

    if (updates.length > 0) {
        await Promise.all(updates);
    }

    return updates.length;
};

// Static method to get meetings by intelligent status
meetingSchema.statics.getMeetingsByIntelligentStatus = async function(targetStatus) {
    const meetings = await this.find({ status: { $ne: 'Cancelled' } });
    return meetings.filter(meeting => meeting.getIntelligentStatus() === targetStatus);
};

// Static method to get active meetings (currently in progress)
meetingSchema.statics.getActiveMeetings = async function() {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    const meetings = await this.find({
        status: { $ne: 'Cancelled' },
        meetingDate: { $gte: today, $lte: now }
    }).populate('meetingTypeId', 'meetingTypeName');
    
    return meetings.filter(meeting => {
        const status = meeting.getIntelligentStatus();
        return status === 'InProgress';
    });
};

// Static method to get upcoming meetings (starting within specified minutes)
meetingSchema.statics.getUpcomingMeetingsInMinutes = async function(minutes = 60) {
    const now = new Date();
    const futureTime = new Date(now.getTime() + minutes * 60000);
    
    const meetings = await this.find({
        status: 'Scheduled',
        meetingDate: { $gte: now }
    }).populate('meetingTypeId', 'meetingTypeName');
    
    return meetings.filter(meeting => {
        const meetingDateTime = meeting.getMeetingDateTime();
        return meetingDateTime >= now && meetingDateTime <= futureTime;
    });
};

// Static method to get meeting statistics with real-time status
meetingSchema.statics.getRealTimeStats = async function() {
    await this.autoUpdateAllStatuses();
    
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const tomorrow = new Date(today.getTime() + 86400000);
    
    const [
        total,
        scheduled,
        inProgress,
        completed,
        cancelled,
        todayTotal,
        tomorrowTotal
    ] = await Promise.all([
        this.countDocuments(),
        this.countDocuments({ status: 'Scheduled' }),
        this.countDocuments({ status: 'InProgress' }),
        this.countDocuments({ status: 'Completed' }),
        this.countDocuments({ status: 'Cancelled' }),
        this.countDocuments({ meetingDate: { $gte: today, $lt: tomorrow } }),
        this.countDocuments({ meetingDate: { $gte: tomorrow, $lt: new Date(tomorrow.getTime() + 86400000) } })
    ]);
    
    return {
        total,
        scheduled,
        inProgress,
        completed,
        cancelled,
        today: todayTotal,
        tomorrow: tomorrowTotal,
        lastUpdated: new Date()
    };
};

// Virtual for intelligent status
meetingSchema.virtual('intelligentStatus').get(function() {
    return this.getIntelligentStatus();
});

// Virtual for meeting date-time
meetingSchema.virtual('meetingDateTime').get(function() {
    return this.getMeetingDateTime();
});

// Virtual for meeting end time
meetingSchema.virtual('meetingEndTime').get(function() {
    const meetingDateTime = this.getMeetingDateTime();
    return new Date(meetingDateTime.getTime() + this.duration * 60000);
});

// Virtual for time remaining/elapsed
meetingSchema.virtual('timeInfo').get(function() {
    const now = new Date();
    const meetingDateTime = this.getMeetingDateTime();
    const meetingEndTime = new Date(meetingDateTime.getTime() + this.duration * 60000);
    
    if (this.status === 'Cancelled') {
        return { status: 'cancelled', message: 'Meeting cancelled' };
    }
    
    if (now < meetingDateTime) {
        const diffMs = meetingDateTime - now;
        const diffHours = Math.floor(diffMs / 3600000);
        const diffMins = Math.floor((diffMs % 3600000) / 60000);
        return { 
            status: 'upcoming', 
            message: `Starts in ${diffHours}h ${diffMins}m`,
            minutesUntilStart: Math.floor(diffMs / 60000)
        };
    } else if (now >= meetingDateTime && now <= meetingEndTime) {
        const elapsed = now - meetingDateTime;
        const elapsedMins = Math.floor(elapsed / 60000);
        const remaining = meetingEndTime - now;
        const remainingMins = Math.floor(remaining / 60000);
        return { 
            status: 'inProgress', 
            message: `${remainingMins}m remaining`,
            minutesElapsed: elapsedMins,
            minutesRemaining: remainingMins
        };
    } else {
        const elapsed = now - meetingEndTime;
        const elapsedHours = Math.floor(elapsed / 3600000);
        const elapsedDays = Math.floor(elapsed / 86400000);
        return { 
            status: 'ended', 
            message: elapsedDays > 0 ? `Ended ${elapsedDays}d ago` : `Ended ${elapsedHours}h ago`,
            minutesSinceEnd: Math.floor(elapsed / 60000)
        };
    }
});

export default mongoose.model('Meeting', meetingSchema);
