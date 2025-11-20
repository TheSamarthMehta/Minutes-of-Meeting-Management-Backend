import MeetingType from '../models/MeetingType.js';

// @desc    Get all meeting types with pagination
// @route   GET /api/meeting-types
// @access  Private
export const getAllMeetingTypes = async (req, res) => {
    try {
        const { 
            search = '', 
            page = 1, 
            limit = 10,
            sortBy = 'meetingTypeName',
            sortOrder = 'asc'
        } = req.query;
        
        // Build query
        const query = search 
            ? { 
                $or: [
                    { meetingTypeName: { $regex: search, $options: 'i' } },
                    { remark: { $regex: search, $options: 'i' } }
                ]
            }
            : {};

        // Calculate pagination
        const pageNum = parseInt(page);
        const limitNum = parseInt(limit);
        const skip = (pageNum - 1) * limitNum;

        // Build sort object
        const sortOptions = {};
        sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

        // Execute query with pagination
        const [meetingTypes, total] = await Promise.all([
            MeetingType.find(query)
                .sort(sortOptions)
                .skip(skip)
                .limit(limitNum),
            MeetingType.countDocuments(query)
        ]);

        // Calculate pagination info
        const totalPages = Math.ceil(total / limitNum);
        const hasNextPage = pageNum < totalPages;
        const hasPrevPage = pageNum > 1;

        res.status(200).json({
            success: true,
            data: meetingTypes,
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
            message: 'Error fetching meeting types',
            error: error.message
        });
    }
};

// @desc    Get single meeting type by ID
// @route   GET /api/meeting-types/:id
// @access  Private
export const getMeetingTypeById = async (req, res) => {
    try {
        const meetingType = await MeetingType.findById(req.params.id);

        if (!meetingType) {
            return res.status(404).json({
                success: false,
                message: 'Meeting type not found'
            });
        }

        res.status(200).json({
            success: true,
            data: meetingType
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Error fetching meeting type',
            error: error.message
        });
    }
};

// @desc    Create new meeting type
// @route   POST /api/meeting-types
// @access  Private/Admin
export const createMeetingType = async (req, res) => {
    try {
        const { meetingTypeName, remarks, category } = req.body;

        // Check if meeting type already exists
        const existingType = await MeetingType.findOne({ meetingTypeName });
        if (existingType) {
            return res.status(400).json({
                success: false,
                message: 'Meeting type with this name already exists'
            });
        }

        const meetingType = await MeetingType.create({
            meetingTypeName,
            remark: remarks, // Map remarks to remark for database
            category: category || undefined
        });

        res.status(201).json({
            success: true,
            message: 'Meeting type created successfully',
            data: meetingType
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: 'Error creating meeting type',
            error: error.message
        });
    }
};

// @desc    Update meeting type
// @route   PUT /api/meeting-types/:id
// @access  Private/Admin
export const updateMeetingType = async (req, res) => {
    try {
        const { meetingTypeName, remarks, category } = req.body;

        // Check if new name already exists
        if (meetingTypeName) {
            const existingType = await MeetingType.findOne({ 
                meetingTypeName, 
                _id: { $ne: req.params.id } 
            });
            if (existingType) {
                return res.status(400).json({
                    success: false,
                    message: 'Meeting type with this name already exists'
                });
            }
        }

        const updateData = {
            meetingTypeName,
            remark: remarks, // Map remarks to remark for database
            category: category || undefined
        };

        // Remove undefined values
        Object.keys(updateData).forEach(key => 
            updateData[key] === undefined && delete updateData[key]
        );

        const meetingType = await MeetingType.findByIdAndUpdate(
            req.params.id,
            updateData,
            { new: true, runValidators: true }
        );

        if (!meetingType) {
            return res.status(404).json({
                success: false,
                message: 'Meeting type not found'
            });
        }

        res.status(200).json({
            success: true,
            message: 'Meeting type updated successfully',
            data: meetingType
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: 'Error updating meeting type',
            error: error.message
        });
    }
};

// @desc    Delete meeting type
// @route   DELETE /api/meeting-types/:id
// @access  Private/Admin
export const deleteMeetingType = async (req, res) => {
    try {
        const meetingType = await MeetingType.findByIdAndDelete(req.params.id);

        if (!meetingType) {
            return res.status(404).json({
                success: false,
                message: 'Meeting type not found'
            });
        }

        res.status(200).json({
            success: true,
            message: 'Meeting type deleted successfully',
            data: {}
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Error deleting meeting type',
            error: error.message
        });
    }
};
