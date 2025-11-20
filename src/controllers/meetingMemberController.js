import MeetingMember from '../models/MeetingMember.js';
import Meeting from '../models/Meeting.js';
import Staff from '../models/Staff.js';

// @desc    Get all members for a meeting
// @route   GET /api/meetings/:meetingId/members
// @access  Private
export const getMeetingMembers = async (req, res) => {
    try {
        const { meetingId } = req.params;

        // Check if meeting exists
        const meeting = await Meeting.findById(meetingId);
        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: 'Meeting not found'
            });
        }

        const members = await MeetingMember.getMeetingMembers(meetingId);

        res.status(200).json({
            success: true,
            data: members,
            total: members.length
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Error fetching meeting members',
            error: error.message
        });
    }
};

// @desc    Get single meeting member
// @route   GET /api/meeting-members/:id
// @access  Private
export const getMeetingMemberById = async (req, res) => {
    try {
        const member = await MeetingMember.findById(req.params.id)
            .populate('meetingId', 'meetingTitle meetingDate')
            .populate('staffId', 'staffName emailAddress mobileNo designation');

        if (!member) {
            return res.status(404).json({
                success: false,
                message: 'Meeting member not found'
            });
        }

        res.status(200).json({
            success: true,
            data: member
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Error fetching meeting member',
            error: error.message
        });
    }
};

// @desc    Add member to meeting
// @route   POST /api/meetings/:meetingId/members
// @access  Private
export const addMeetingMember = async (req, res) => {
    try {
        const { meetingId } = req.params;
        const { staffId, isPresent, remarks } = req.body;

        // Check if meeting exists
        const meeting = await Meeting.findById(meetingId);
        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: 'Meeting not found'
            });
        }

        // Check if staff exists
        const staff = await Staff.findById(staffId);
        if (!staff) {
            return res.status(404).json({
                success: false,
                message: 'Staff member not found'
            });
        }

        // Check if member already added
        const existingMember = await MeetingMember.findOne({ meetingId, staffId });
        if (existingMember) {
            return res.status(400).json({
                success: false,
                message: 'Staff member is already added to this meeting'
            });
        }

        const member = await MeetingMember.create({
            meetingId,
            staffId,
            isPresent: isPresent || false,
            remarks
        });

        const populatedMember = await MeetingMember.findById(member._id)
            .populate('staffId', 'staffName emailAddress mobileNo designation');

        res.status(201).json({
            success: true,
            message: 'Member added to meeting successfully',
            data: populatedMember
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: 'Error adding member to meeting',
            error: error.message
        });
    }
};

// @desc    Add multiple members to meeting
// @route   POST /api/meetings/:meetingId/members/bulk
// @access  Private
export const addMultipleMeetingMembers = async (req, res) => {
    try {
        const { meetingId } = req.params;
        const { staffIds } = req.body; // Array of staff IDs

        if (!Array.isArray(staffIds) || staffIds.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Please provide an array of staff IDs'
            });
        }

        // Check if meeting exists
        const meeting = await Meeting.findById(meetingId);
        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: 'Meeting not found'
            });
        }

        // Get existing members to avoid duplicates
        const existingMembers = await MeetingMember.find({ meetingId });
        const existingStaffIds = existingMembers.map(m => m.staffId.toString());

        // Filter out already added staff
        const newStaffIds = staffIds.filter(id => !existingStaffIds.includes(id.toString()));

        if (newStaffIds.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'All staff members are already added to this meeting'
            });
        }

        // Verify all staff exist
        const staffMembers = await Staff.find({ _id: { $in: newStaffIds } });
        if (staffMembers.length !== newStaffIds.length) {
            return res.status(404).json({
                success: false,
                message: 'One or more staff members not found'
            });
        }

        // Create members in bulk
        const membersToCreate = newStaffIds.map(staffId => ({
            meetingId,
            staffId,
            isPresent: false
        }));

        const members = await MeetingMember.insertMany(membersToCreate);

        res.status(201).json({
            success: true,
            message: `${members.length} member(s) added to meeting successfully`,
            data: members
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: 'Error adding members to meeting',
            error: error.message
        });
    }
};

// @desc    Update meeting member (attendance, remarks)
// @route   PUT /api/meeting-members/:id
// @access  Private
export const updateMeetingMember = async (req, res) => {
    try {
        const { isPresent, remarks } = req.body;

        const member = await MeetingMember.findByIdAndUpdate(
            req.params.id,
            { isPresent, remarks },
            { new: true, runValidators: true }
        )
            .populate('meetingId', 'meetingTitle meetingDate')
            .populate('staffId', 'staffName emailAddress mobileNo designation');

        if (!member) {
            return res.status(404).json({
                success: false,
                message: 'Meeting member not found'
            });
        }

        res.status(200).json({
            success: true,
            message: 'Meeting member updated successfully',
            data: member
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: 'Error updating meeting member',
            error: error.message
        });
    }
};

// @desc    Mark attendance
// @route   PUT /api/meeting-members/:id/attendance
// @access  Private
export const markAttendance = async (req, res) => {
    try {
        const { isPresent } = req.body;

        const member = await MeetingMember.findById(req.params.id);

        if (!member) {
            return res.status(404).json({
                success: false,
                message: 'Meeting member not found'
            });
        }

        if (isPresent) {
            await member.markPresent();
        } else {
            await member.markAbsent();
        }

        // Populate staffId before returning
        await member.populate('staffId', 'staffName emailAddress mobileNo designation');

        res.status(200).json({
            success: true,
            message: `Attendance marked as ${isPresent ? 'present' : 'absent'}`,
            data: member
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: 'Error marking attendance',
            error: error.message
        });
    }
};

// @desc    Remove member from meeting
// @route   DELETE /api/meeting-members/:id
// @access  Private
export const removeMeetingMember = async (req, res) => {
    try {
        const member = await MeetingMember.findByIdAndDelete(req.params.id);

        if (!member) {
            return res.status(404).json({
                success: false,
                message: 'Meeting member not found'
            });
        }

        res.status(200).json({
            success: true,
            message: 'Member removed from meeting successfully',
            data: {}
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Error removing member from meeting',
            error: error.message
        });
    }
};

// @desc    Get attendance statistics for a meeting
// @route   GET /api/meetings/:meetingId/attendance
// @access  Private
export const getMeetingAttendance = async (req, res) => {
    try {
        const { meetingId } = req.params;

        // Check if meeting exists
        const meeting = await Meeting.findById(meetingId);
        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: 'Meeting not found'
            });
        }

        const attendance = await MeetingMember.getAttendanceCount(meetingId);

        res.status(200).json({
            success: true,
            data: {
                ...attendance,
                attendancePercentage: attendance.total > 0 
                    ? parseFloat(((attendance.present / attendance.total) * 100).toFixed(2))
                    : 0
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Error fetching meeting attendance',
            error: error.message
        });
    }
};

// @desc    Bulk update attendance for multiple members
// @route   PUT /api/meetings/:meetingId/attendance/bulk
// @access  Private
export const bulkUpdateAttendance = async (req, res) => {
    try {
        const { meetingId } = req.params;
        const { updates } = req.body; // Array of { memberId, isPresent, remarks }

        if (!Array.isArray(updates) || updates.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Please provide an array of attendance updates'
            });
        }

        // Check if meeting exists
        const meeting = await Meeting.findById(meetingId);
        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: 'Meeting not found'
            });
        }

        // Process updates
        const updatePromises = updates.map(async (update) => {
            const { memberId, isPresent, remarks } = update;
            
            const member = await MeetingMember.findOne({
                _id: memberId,
                meetingId: meetingId
            });

            if (!member) {
                return { memberId, success: false, error: 'Member not found' };
            }

            member.isPresent = isPresent;
            if (remarks !== undefined) {
                member.remarks = remarks;
            }
            
            await member.save();
            return { memberId, success: true, data: member };
        });

        const results = await Promise.all(updatePromises);
        const successful = results.filter(r => r.success).length;
        const failed = results.filter(r => !r.success);

        res.status(200).json({
            success: true,
            message: `${successful} attendance record(s) updated successfully`,
            data: {
                successful: results.filter(r => r.success).map(r => r.data),
                failed: failed
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Error updating attendance records',
            error: error.message
        });
    }
};

// @desc    Mark all members present for a meeting
// @route   PUT /api/meetings/:meetingId/attendance/mark-all-present
// @access  Private
export const markAllPresent = async (req, res) => {
    try {
        const { meetingId } = req.params;

        // Check if meeting exists
        const meeting = await Meeting.findById(meetingId);
        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: 'Meeting not found'
            });
        }

        const result = await MeetingMember.updateMany(
            { meetingId },
            { $set: { isPresent: true } }
        );

        res.status(200).json({
            success: true,
            message: `${result.modifiedCount} member(s) marked as present`,
            data: {
                updated: result.modifiedCount
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Error marking all members present',
            error: error.message
        });
    }
};

// @desc    Mark all members absent for a meeting
// @route   PUT /api/meetings/:meetingId/attendance/mark-all-absent
// @access  Private
export const markAllAbsent = async (req, res) => {
    try {
        const { meetingId } = req.params;

        // Check if meeting exists
        const meeting = await Meeting.findById(meetingId);
        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: 'Meeting not found'
            });
        }

        const result = await MeetingMember.updateMany(
            { meetingId },
            { $set: { isPresent: false } }
        );

        res.status(200).json({
            success: true,
            message: `${result.modifiedCount} member(s) marked as absent`,
            data: {
                updated: result.modifiedCount
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Error marking all members absent',
            error: error.message
        });
    }
};
