import { useState, useMemo, useEffect } from 'react';
import axios from 'axios';
import type { FormEvent } from 'react';
import {
Box,
Typography,
Button,
IconButton,
TextField,
InputAdornment,
FormControl,
Select,
MenuItem,
Chip,
Paper,
Table,
TableBody,
TableCell,
TableContainer,
TableHead,
TableRow,
Avatar,
Dialog,
DialogTitle,
DialogContent,
DialogActions,
Snackbar,
Alert,
Stack,
Divider,
Tooltip
} from '@mui/material';
import {
Search,
Plus,
Users,
UserCheck,
Eye,
Ban,
X,
Copy,
Check,
RefreshCw,
EyeOff,
Mail,
Phone,
ShieldAlert,
ShieldCheck,
KeyRound,
AlertTriangle,
Calendar,
Filter
} from 'lucide-react';

type EmployeeStatus = 'Active' | 'Banned';

interface Employee {
id: string;
dbId: number;
name: string;
designation: string;
email: string;
phone: string;
status: EmployeeStatus;
username: string;
password: string;
joinedDate: string;
avatarBg: string;
avatarColor: string;
}

interface EmployeeFormData {
name: string;
designation: string;
email: string;
phone: string;
username: string;
password: string;
}

interface ToastData {
message: string;
subtext: string;
type: 'success' | 'error';
}

interface ConfirmAction {
employee: Employee;
targetStatus: EmployeeStatus;
}

type FormErrors = Partial<Record<keyof EmployeeFormData, string>>;

const DESIGNATION_OPTIONS = ['Employee'];

const AVATAR_PALETTES = [
{ bg: '#E0E7FF', color: '#4338CA' },
{ bg: '#D1FAE5', color: '#047857' },
{ bg: '#F3E8FF', color: '#7E22CE' },
{ bg: '#DBEAFE', color: '#1D4ED8' },
{ bg: '#FFE4E6', color: '#BE123C' },
{ bg: '#FEF3C7', color: '#B45309' }
];

// No dummy data; populate from your API or add employees via the modal.
const INITIAL_EMPLOYEES: Employee[] = [];
const API_URL = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const getInitials = (name: string): string => {
if (!name) return 'EM';
const parts = name.trim().split(/\s+/);
if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const generateStrongPassword = (): string => {
const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const lower = 'abcdefghijkmnopqrstuvwxyz';
const numbers = '23456789';
const symbols = '!@#$%^&*';
const all = upper + lower + numbers + symbols;
const randomIndex = (length: number) => crypto.getRandomValues(new Uint32Array(1))[0] % length;

let password = '';
password += upper[randomIndex(upper.length)];
password += lower[randomIndex(lower.length)];
password += numbers[randomIndex(numbers.length)];
password += symbols[randomIndex(symbols.length)];

for (let i = 4; i < 12; i++) {
password += all[randomIndex(all.length)];
}

const characters = password.split('');
for (let i = characters.length - 1; i > 0; i--) {
  const j = randomIndex(i + 1);
  [characters[i], characters[j]] = [characters[j], characters[i]];
}
return characters.join('');
};

const generateUsername = (name: string, id: number): string => {
const cleanName = name
.trim()
.toLowerCase()
.replace(/[^a-z0-9 ]/g, '')
.split(/\s+/)
.filter(Boolean)
.join('.');

return `${cleanName || 'employee'}.${id}`;
};

export default function EmployeeManagement() {
const [employees, setEmployees] = useState<Employee[]>(INITIAL_EMPLOYEES);
const [createdEmployee, setCreatedEmployee] = useState<Employee | null>(null);

  const getHeaders = () => {
    const token = localStorage.getItem("token");

    return {
      Authorization: `Bearer ${token}`,
    };
  };

  const fetchEmployees = async () => {
    try {
      const response = await axios.get(
        `${API_URL}/admin/employees`,
        { headers: getHeaders() }
      );

      const employeeList = response.data.employees || [];

      setEmployees(
        employeeList.map((emp: any, index: number) => {
          const palette = AVATAR_PALETTES[index % AVATAR_PALETTES.length];

          return {
            id: emp.employeeId,
            dbId: emp.id,
            name: emp.name,
            designation: emp.designation || 'Employee',
            email: emp.email,
            phone: emp.phone || 'Not provided',
            status: emp.status,
            username: emp.username,
            password: '',
            joinedDate: emp.joinedDate
              ? new Date(emp.joinedDate).toLocaleDateString('en-GB', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric'
                })
              : '',
            avatarBg: palette.bg,
            avatarColor: palette.color
          };
        })
      );
    } catch (error: any) {
      console.error(
        'Error fetching employees:',
        error.response?.data || error
      );

      showToast(
        'Unable to load employees',
        error.response?.data?.message || 'Please check the API connection.',
        'error'
      );
    }
  };

const [searchQuery, setSearchQuery] = useState('');
const [statusFilter, setStatusFilter] = useState<'All' | EmployeeStatus>('All');

const [isAddModalOpen, setIsAddModalOpen] = useState(false);
const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);

const [showAddPassword, setShowAddPassword] = useState(true);
const [showDialogPassword, setShowDialogPassword] = useState(false);
const [copiedField, setCopiedField] = useState<string | null>(null);

const [toast, setToast] = useState<ToastData | null>(null);

const [formData, setFormData] = useState({
name: '',
designation: 'Employee',
email: '',
phone: '',
username: '',
password: ''
});

const [formErrors, setFormErrors] = useState<FormErrors>({});

const [isEditingCredentials, setIsEditingCredentials] = useState(false);
const [editUsernameInput, setEditUsernameInput] = useState('');
const [editPasswordInput, setEditPasswordInput] = useState('');

const selectedEmployee = useMemo(
() => employees.find((emp) => emp.id === selectedEmployeeId) ?? null,
[employees, selectedEmployeeId]
);

// Generate next employee ID
const nextIdNumber = useMemo(() => {
const nums = employees.map((emp) => parseInt(emp.id.replace('EMP-', ''), 10) || 100);
return Math.max(...nums, 100) + 1;
}, [employees]);

// Employee statistics
const stats = useMemo(() => {
const total = employees.length;
const active = employees.filter((emp) => emp.status === 'Active').length;
const banned = employees.filter((emp) => emp.status === 'Banned').length;
return { total, active, banned };
}, [employees]);

// Filter employees by status and search query (ID, name, username, designation, email)
const filteredEmployees = useMemo(() => {
  return employees.filter((emp) => {
    const matchesStatus =
      statusFilter === 'All' || emp.status === statusFilter;

    const query = searchQuery.toLowerCase().trim();

    const matchesSearch =
      !query ||
      emp.id.toLowerCase().includes(query) ||
      emp.name.toLowerCase().includes(query) ||
      emp.username.toLowerCase().includes(query) ||
      emp.designation.toLowerCase().includes(query) ||
      emp.email.toLowerCase().includes(query);

    return matchesStatus && matchesSearch;
  });
}, [employees, searchQuery, statusFilter]);

const showToast = (
message: string,
subtext = '',
type: 'success' | 'error' = 'success'
): void => {
setToast({ message, subtext, type });
};

useEffect(() => {
if (!toast) return;
const timer = window.setTimeout(() => setToast(null), 5000);
return () => window.clearTimeout(timer);
}, [toast]);

useEffect(() => {
  fetchEmployees();
}, []);

const handleCopy = async (
text: string,
key: string,
label = 'Copied'
): Promise<void> => {
try {
await navigator.clipboard.writeText(text);
setCopiedField(key);
showToast(`${label} copied to clipboard`, text, 'success');
window.setTimeout(() => setCopiedField(null), 2000);
} catch {
showToast('Unable to copy to clipboard', 'Please try again.', 'error');
}
};

const handleCopyAllEmployeeDetails = (): void => {
  if (!selectedEmployee) return;

  const employeeDetails = `Employee Details

Employee ID: ${selectedEmployee.id}
Name: ${selectedEmployee.name}
Designation: ${selectedEmployee.designation}
Email: ${selectedEmployee.email}
Phone: ${selectedEmployee.phone || 'Not provided'}
Username: ${selectedEmployee.username}
Password: ${selectedEmployee.password || 'Not available'}
Status: ${selectedEmployee.status}
Joined Date: ${selectedEmployee.joinedDate}`;

  handleCopy(
    employeeDetails,
    'all-view-employee-details',
    'Employee details'
  );
};

const handleUpdateCredentials = async (): Promise<void> => {
  if (!selectedEmployee) return;

  const username = editUsernameInput.trim();
  const password = editPasswordInput.trim();

  if (!username || password.length < 6) {
    showToast(
      'Invalid credentials',
      'Username is required and password must be at least 6 characters.',
      'error'
    );
    return;
  }

  try {
    const response = await axios.put(
      `${API_URL}/admin/employees/${selectedEmployee.dbId}/credentials`,
      {
        username,
        password
      },
      {
        headers: getHeaders()
      }
    );

    const updatedEmployee = response.data.employee;

    setEmployees((prev) =>
      prev.map((emp) =>
        emp.dbId === selectedEmployee.dbId
          ? {
              ...emp,
              username: updatedEmployee.username,
              password
            }
          : emp
      )
    );

    setIsEditingCredentials(false);
    setShowDialogPassword(true);

    showToast(
      'Credentials updated',
      `Updated login for ${selectedEmployee.name} (@${username}).`,
      'success'
    );

  } catch (error: any) {
    console.error(
      'Update credentials error:',
      error.response?.data || error
    );

    showToast(
      'Unable to update credentials',
      error.response?.data?.message || 'Please try again.',
      'error'
    );
  }
};
const handleAutoGenerateCredentials = (): void => {
const generatedUsername = generateUsername(formData.name, nextIdNumber);
const generatedPassword = generateStrongPassword();

setFormData((prev) => ({
  ...prev,
  username: generatedUsername,
  password: generatedPassword
}));

setFormErrors((prev) => ({ ...prev, username: '', password: '' }));


};

const openViewDialog = (empId: string): void => {
setSelectedEmployeeId(empId);
setShowDialogPassword(false);
setIsEditingCredentials(false);
setEditUsernameInput('');
setEditPasswordInput('');
};

const openAddModal = (): void => {
setFormData({
name: '',
designation: 'Employee',
email: '',
phone: '',
username: '',
password: ''
});
setFormErrors({});
setShowAddPassword(true);
setIsAddModalOpen(true);
};

const handleAddEmployee = async (e: FormEvent): Promise<void> => {
  e.preventDefault();

  const errors: FormErrors = {};

  if (!formData.name.trim()) {
    errors.name = 'Full name is required';
  }

  if (!formData.email.trim()) {
    errors.email = 'Email ID is required';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
    errors.email = 'Enter a valid email address';
  }

  if (!formData.username.trim()) {
    errors.username = 'Username is required';
  }

  if (!formData.password.trim() || formData.password.length < 6) {
    errors.password = 'Password must be at least 6 characters';
  }

  if (Object.keys(errors).length > 0) {
    setFormErrors(errors);
    return;
  }

  try {
    const response = await axios.post(
      `${API_URL}/admin/employees`,
      {
        name: formData.name.trim(),
        designation: formData.designation,
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        username: formData.username.trim(),
        password: formData.password
      },
      {
        headers: getHeaders()
      }
    );

    const emp = response.data.employee;

    const palette = AVATAR_PALETTES[employees.length % AVATAR_PALETTES.length];

    const newEmployee: Employee = {
      id: emp.employeeId,
      dbId: emp.id,
      name: emp.name,
      designation: emp.designation || 'Employee',
      email: emp.email,
      phone: emp.phone || 'Not provided',
      status: emp.status,
      username: emp.username,
      password: emp.password,
      joinedDate: emp.joinedDate
        ? new Date(emp.joinedDate).toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric'
          })
        : '',
      avatarBg: palette.bg,
      avatarColor: palette.color
    };

    setEmployees((prev) => [newEmployee, ...prev]);
    setCreatedEmployee(newEmployee);
    setIsAddModalOpen(false);

    showToast(
      `${newEmployee.name} added successfully (${newEmployee.id})`,
      `Username: ${newEmployee.username}`,
      'success'
    );

  } catch (error: any) {
    console.error(
      'Add employee error:',
      error.response?.data || error
    );

    showToast(
      'Unable to add employee',
      error.response?.data?.message || 'Please check the API connection.',
      'error'
    );
  }
};

const triggerStatusChange = (employee: Employee): void => {
const targetStatus: EmployeeStatus =
employee.status === 'Active' ? 'Banned' : 'Active';
setConfirmAction({ employee, targetStatus });
};


const executeStatusChange = async (): Promise<void> => {
  if (!confirmAction) return;

  const { employee, targetStatus } = confirmAction;

  try {
    // Save the status in the database first
    const response = await axios.patch(
      `${API_URL}/admin/employees/${employee.dbId}/status`,
      { status: targetStatus },
      { headers: getHeaders() }
    );

    const updatedEmployee = response.data.employee;

    // Update the UI only after the database update succeeds
    setEmployees((prev) =>
      prev.map((item) =>
        item.dbId === employee.dbId
          ? { ...item, status: updatedEmployee.status }
          : item
      )
    );

    // Close confirmation dialog
    setConfirmAction(null);

    if (updatedEmployee.status === 'Banned') {
      showToast(
        `${employee.name} has been banned`,
        'Portal access is revoked until the account is set to Active.',
        'error'
      );
    } else {
      showToast(
        `${employee.name} is now Active`,
        'Employee can now sign in and perform assigned actions.',
        'success'
      );
    }
  } catch (error: any) {
    console.error(
      'Update employee status error:',
      error.response?.data || error
    );

    showToast(
      'Unable to update employee status',
      error.response?.data?.message || 'Please try again.',
      'error'
    );
  }
};


return (
<Box
sx={{
minHeight: '100vh',
bgcolor: '#F8FAFC',
color: '#1E293B',
py: { xs: 3, sm: 4 },
px: { xs: 2, sm: 3, lg: 4 }
}}
>
<Box sx={{ maxWidth: 1440, mx: 'auto', width: '100%' }}>

      {/* Header */}
      <Box sx={{ mb: 3 }}>
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Box
            sx={{
              width: 40,
              height: 40,
              borderRadius: 2.5,
              bgcolor: '#4F6CF8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              boxShadow: '0 2px 6px rgba(79, 108, 248, 0.35)',
              flexShrink: 0
            }}
          >
            <Users size={21} />
          </Box>

          <Box>
            <Typography
              variant="h5"
              sx={{
                fontWeight: 700,
                color: '#0F172A',
                letterSpacing: '-0.02em'
              }}
            >
              Employee Management
            </Typography>

            <Typography variant="body2" sx={{ color: '#64748B', mt: 0.5 }}>
              Manage employee accounts, credentials, and portal access permissions.
            </Typography>
          </Box>
        </Stack>

        {/* Search, Status Filter, and Add Employee Row */}
        <Paper
          elevation={0}
          sx={{
            mt: 2.5,
            p: 1.5,
            bgcolor: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: '14px'
          }}
        >
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.5}
            alignItems={{ xs: 'stretch', sm: 'center' }}
          >
            <TextField
              fullWidth
              size="small"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ID, name, username, email..."
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Search size={16} color="#94A3B8" />
                  </InputAdornment>
                )
              }}
              sx={{
                bgcolor: '#FFFFFF',
                borderRadius: '12px',
                '& .MuiOutlinedInput-root': {
                  borderRadius: '12px',
                  height: 42,
                  '& fieldset': { borderColor: '#E2E8F0' },
                  '&:hover fieldset': { borderColor: '#CBD5E1' },
                  '&.Mui-focused fieldset': {
                    borderColor: '#4F6CF8',
                    borderWidth: 1.5
                  }
                }
              }}
            />

            <FormControl
              size="small"
              sx={{ minWidth: { xs: '100%', sm: 165 }, flexShrink: 0 }}
            >
              <Select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'All' | EmployeeStatus)
                }
                startAdornment={
                  <InputAdornment position="start">
                    <Filter size={15} color="#94A3B8" />
                  </InputAdornment>
                }
                sx={{
                  bgcolor: '#fff',
                  borderRadius: '12px',
                  height: 42,
                  fontSize: '0.875rem',
                  fontWeight: 500,
                  color: '#334155',
                  '& .MuiOutlinedInput-notchedOutline': {
                    borderColor: '#E2E8F0'
                  },
                  '&:hover .MuiOutlinedInput-notchedOutline': {
                    borderColor: '#CBD5E1'
                  },
                  '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                    borderColor: '#4F6CF8'
                  }
                }}
              >
                <MenuItem value="All">All Status</MenuItem>
                <MenuItem value="Active">Active</MenuItem>
                <MenuItem value="Banned">Banned</MenuItem>
              </Select>
            </FormControl>

            <Button
              type="button"
              variant="contained"
              startIcon={<Plus size={16} strokeWidth={2.5} />}
              onClick={openAddModal}
              sx={{
                px: 2.5,
                height: 42,
                borderRadius: '12px',
                textTransform: 'none',
                fontWeight: 600,
                fontSize: '0.875rem',
                bgcolor: '#4F6CF8',
                boxShadow: '0 2px 8px rgba(79, 108, 248, 0.25)',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                '&:hover': { bgcolor: '#405CE6' }
              }}
            >
              Add Employee
            </Button>
          </Stack>
        </Paper>

        {/* Segmented Count Filter Tabs */}
        <Box
          sx={{
            mt: 2.25,
            display: 'inline-flex',
            maxWidth: '100%',
            overflowX: 'auto',
            p: 0.5,
            borderRadius: '9999px',
            bgcolor: '#F1F5F9',
            border: '1px solid #E2E8F0',
            gap: 0.5,
            '&::-webkit-scrollbar': { display: 'none' },
            scrollbarWidth: 'none'
          }}
        >
          {[
            {
              key: 'All' as const,
              label: 'ALL',
              count: stats.total,
              badgeBg: '#0F172A',
              badgeColor: '#FFFFFF'
            },
            {
              key: 'Active' as const,
              label: 'ACTIVE',
              count: stats.active,
              badgeBg: '#DCFCE7',
              badgeColor: '#047857'
            },
            {
              key: 'Banned' as const,
              label: 'BANNED',
              count: stats.banned,
              badgeBg: '#FFE4E6',
              badgeColor: '#E11D48'
            }
          ].map((tab) => {
            const isSelected = statusFilter === tab.key;

            return (
              <Button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 1,
                  px: { xs: 1.5, sm: 2 },
                  py: 0.75,
                  borderRadius: '9999px',
                  textTransform: 'uppercase',
                  fontSize: { xs: '0.7rem', sm: '0.75rem' },
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  minWidth: 'auto',
                  color: isSelected ? '#0F172A' : '#475569',
                  bgcolor: isSelected ? '#FFFFFF' : 'transparent',
                  boxShadow: isSelected
                    ? '0 1px 3px rgba(15, 23, 42, 0.08), 0 1px 2px rgba(15, 23, 42, 0.04)'
                    : 'none',
                  '&:hover': {
                    bgcolor: isSelected
                      ? '#FFFFFF'
                      : 'rgba(255, 255, 255, 0.6)',
                    color: '#0F172A'
                  }
                }}
              >
                <span>{tab.label}</span>
                <Box
                  component="span"
                  sx={{
                    minWidth: 22,
                    height: 22,
                    px: 0.75,
                    borderRadius: '9999px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    bgcolor: tab.badgeBg,
                    color: tab.badgeColor
                  }}
                >
                  {tab.count}
                </Box>
              </Button>
            );
          })}
        </Box>
      </Box>

    {/* Employee Table Card */}
    <Paper
      elevation={0}
      sx={{
        borderRadius: 3,
        border: '1px solid #E2E8F0',
        overflow: 'hidden',
        bgcolor: '#fff'
      }}
    >
      <Box
        sx={{
          px: { xs: 2, sm: 3 },
          py: 2,
          borderBottom: '1px solid #F1F5F9',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}
      >
        <Stack direction="row" spacing={1} alignItems="center">
          <Typography variant="subtitle1" sx={{ fontWeight: 600, color: '#0F172A' }}>
            Employee Directory
          </Typography>
          <Chip
            label={filteredEmployees.length}
            size="small"
            sx={{
              height: 22,
              fontSize: '0.75rem',
              fontWeight: 600,
              bgcolor: '#F1F5F9',
              color: '#64748B'
            }}
          />
        </Stack>

        {(searchQuery || statusFilter !== 'All') && (
          <Button
            size="small"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('All');
            }}
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              fontSize: '0.75rem',
              color: '#4F6CF8'
            }}
          >
            Clear filters
          </Button>
        )}
      </Box>

      <TableContainer sx={{ overflowX: { xs: 'auto', lg: 'visible' } }}>
        <Table sx={{ width: '100%' }}>
          <TableHead>
            <TableRow sx={{ bgcolor: '#F8FAFC' }}>
              {['ID', 'Name', 'Designation', 'Email ID', 'Status', 'View / Actions'].map(
                (col, idx) => (
                  <TableCell
                    key={col}
                    align={idx === 5 ? 'right' : 'left'}
                    sx={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      color: '#64748B',
                      borderBottom: '1px solid #F1F5F9',
                      py: 1.75,
                      px: { xs: 1.5, sm: 2, xl: 3 },
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {col}
                  </TableCell>
                )
              )}
            </TableRow>
          </TableHead>

          <TableBody>
            {filteredEmployees.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ py: 7, borderBottom: 'none' }}>
                  <Box
                    sx={{
                      width: 48,
                      height: 48,
                      borderRadius: '50%',
                      bgcolor: '#F1F5F9',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#94A3B8',
                      mx: 'auto',
                      mb: 1.5
                    }}
                  >
                    <Search size={20} />
                  </Box>
                  <Typography variant="body2" sx={{ fontWeight: 600, color: '#334155' }}>
                    No employees found
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#94A3B8' }}>
                    Click &ldquo;Add Employee&rdquo; to create an account or adjust your filters.
                  </Typography>
                </TableCell>
              </TableRow>
            ) : (
              filteredEmployees.map((emp) => {
                const isBanned = emp.status === 'Banned';
                return (
                  <TableRow
                    key={emp.id}
                    hover
                    sx={{
                      bgcolor: isBanned ? 'rgba(255, 241, 242, 0.35)' : 'inherit',
                      '&:hover': {
                        bgcolor: isBanned
                          ? 'rgba(255, 241, 242, 0.65) !important'
                          : '#F8FAFC !important'
                      },
                      '& td': {
                        borderBottom: '1px solid #F1F5F9',
                        py: { xs: 1.5, xl: 2 },
                        px: { xs: 1.5, sm: 2, xl: 3 }
                      }
                    }}
                  >
                    <TableCell
                      sx={{
                        fontFamily: 'monospace',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        color: '#475569',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {emp.id}
                    </TableCell>

                    <TableCell>
                      <Stack direction="row" spacing={1.25} alignItems="center">
                        <Avatar
                          sx={{
                            width: { xs: 32, xl: 36 },
                            height: { xs: 32, xl: 36 },
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            bgcolor: isBanned ? '#FFE4E6' : emp.avatarBg,
                            color: isBanned ? '#BE123C' : emp.avatarColor
                          }}
                        >
                          {getInitials(emp.name)}
                        </Avatar>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography
                            variant="body2"
                            sx={{
                              fontWeight: 600,
                              color: '#0F172A',
                              maxWidth: { xs: 130, xl: 200 },
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {emp.name}
                          </Typography>
                          <Typography
                            variant="caption"
                            sx={{
                              fontFamily: 'monospace',
                              color: '#94A3B8',
                              display: 'block',
                              maxWidth: { xs: 130, xl: 200 },
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            @{emp.username}
                          </Typography>
                        </Box>
                      </Stack>
                    </TableCell>

                    <TableCell sx={{ color: '#475569', fontSize: '0.875rem' }}>
                      <Tooltip title={emp.designation} placement="top">
                        <Box
                          sx={{
                            maxWidth: { xs: 130, xl: 190 },
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {emp.designation}
                        </Box>
                      </Tooltip>
                    </TableCell>

                    <TableCell sx={{ color: '#475569', fontSize: '0.875rem' }}>
                      <Tooltip title={emp.email} placement="top">
                        <Box
                          sx={{
                            maxWidth: { xs: 160, xl: 230 },
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {emp.email}
                        </Box>
                      </Tooltip>
                    </TableCell>

                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      <Chip
                        size="small"
                        label={
                          <Stack direction="row" spacing={0.75} alignItems="center">
                            <Box
                              sx={{
                                width: 6,
                                height: 6,
                                borderRadius: '50%',
                                bgcolor: isBanned ? '#F43F5E' : '#10B981'
                              }}
                            />
                            <span>{emp.status}</span>
                          </Stack>
                        }
                        sx={{
                          fontWeight: 600,
                          fontSize: '0.75rem',
                          bgcolor: isBanned ? '#FFF1F2' : '#ECFDF5',
                          color: isBanned ? '#BE123C' : '#047857',
                          border: '1px solid',
                          borderColor: isBanned ? '#FECDD3' : '#A7F3D0'
                        }}
                      />
                    </TableCell>

                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <Stack
                        direction="row"
                        spacing={1}
                        justifyContent="flex-end"
                        alignItems="center"
                      >
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<Eye size={14} />}
                          onClick={() => openViewDialog(emp.id)}
                          sx={{
                            textTransform: 'none',
                            fontWeight: 600,
                            fontSize: '0.75rem',
                            borderRadius: 2,
                            color: '#334155',
                            borderColor: '#E2E8F0',
                            bgcolor: '#fff',
                            px: 1.5,
                            py: 0.5,
                            '&:hover': {
                              bgcolor: '#F8FAFC',
                              borderColor: '#CBD5E1'
                            }
                          }}
                        >
                          View
                        </Button>

                        {isBanned ? (
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<UserCheck size={14} />}
                            onClick={() => triggerStatusChange(emp)}
                            sx={{
                              textTransform: 'none',
                              fontWeight: 600,
                              fontSize: '0.75rem',
                              borderRadius: 2,
                              color: '#047857',
                              borderColor: '#A7F3D0',
                              bgcolor: '#ECFDF5',
                              px: 1.5,
                              py: 0.5,
                              '&:hover': {
                                bgcolor: '#D1FAE5',
                                borderColor: '#6EE7B7'
                              }
                            }}
                          >
                            Active
                          </Button>
                        ) : (
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<Ban size={14} />}
                            onClick={() => triggerStatusChange(emp)}
                            sx={{
                              textTransform: 'none',
                              fontWeight: 600,
                              fontSize: '0.75rem',
                              borderRadius: 2,
                              color: '#BE123C',
                              borderColor: '#FECDD3',
                              bgcolor: '#FFF1F2',
                              px: 1.5,
                              py: 0.5,
                              '&:hover': {
                                bgcolor: '#FFE4E6',
                                borderColor: '#FDA4AF'
                              }
                            }}
                          >
                            Ban
                          </Button>
                        )}
                      </Stack>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>

  {/* Add Employee Dialog */}
  <Dialog
    open={isAddModalOpen}
    onClose={() => setIsAddModalOpen(false)}
    maxWidth="sm"
    fullWidth
    PaperProps={{ sx: { borderRadius: 3 } }}
  >
    <DialogTitle
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottom: '1px solid #F1F5F9',
        py: 2,
        px: 3
      }}
    >
      <Box>
        <Typography variant="h6" sx={{ fontWeight: 700, color: '#0F172A' }}>
          Add New Employee
        </Typography>
        <Typography variant="caption" sx={{ color: '#64748B' }}>
          Create an account and assign special login credentials.
        </Typography>
      </Box>
      <IconButton onClick={() => setIsAddModalOpen(false)} size="small">
        <X size={18} />
      </IconButton>
    </DialogTitle>

    <form onSubmit={handleAddEmployee}>
      <DialogContent sx={{ p: 3 }}>
        <Stack spacing={2.25}>
          <TextField
            fullWidth
            size="small"
            label="Full Name"
            required
            value={formData.name}
            onChange={(e) => {
              setFormData((prev) => ({ ...prev, name: e.target.value }));
              if (formErrors.name) setFormErrors((prev) => ({ ...prev, name: '' }));
            }}
            error={Boolean(formErrors.name)}
            helperText={formErrors.name}
            placeholder="e.g. Aarav Sharma"
          />

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <FormControl fullWidth size="small">
              <Typography
                variant="caption"
                sx={{ fontWeight: 600, color: '#475569', mb: 0.5 }}
              >
                Designation
              </Typography>
              <Select
                value={formData.designation}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, designation: e.target.value }))
                }
              >
                {DESIGNATION_OPTIONS.map((role) => (
                  <MenuItem key={role} value={role}>
                    {role}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <Box sx={{ width: '100%' }}>
              <Typography
                variant="caption"
                sx={{ fontWeight: 600, color: '#475569', mb: 0.5, display: 'block' }}
              >
                Phone Number
              </Typography>
              <TextField
                fullWidth
                size="small"
                value={formData.phone}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, phone: e.target.value }))
                }
                placeholder="+91 98200 00000"
              />
            </Box>
          </Stack>

          <TextField
            fullWidth
            size="small"
            type="email"
            label="Email ID"
            required
            value={formData.email}
            onChange={(e) => {
              setFormData((prev) => ({ ...prev, email: e.target.value }));
              if (formErrors.email) setFormErrors((prev) => ({ ...prev, email: '' }));
            }}
            error={Boolean(formErrors.email)}
            helperText={formErrors.email}
            placeholder="name@fincrest.in"
          />

          {/* Special Credentials Box */}
          <Paper
            elevation={0}
            sx={{
              p: 2,
              borderRadius: 2.5,
              bgcolor: 'rgba(238, 242, 255, 0.7)',
              border: '1px solid #E0E7FF'
            }}
          >
            <Stack
              direction="row"
              alignItems="center"
              justifyContent="space-between"
              sx={{ mb: 1.5 }}
            >
              <Stack direction="row" spacing={0.75} alignItems="center">
                <KeyRound size={15} color="#4F6CF8" />
                <Typography variant="caption" sx={{ fontWeight: 700, color: '#1E1B4B' }}>
                  Special Login Credentials
                </Typography>
              </Stack>

              <Button
                size="small"
                startIcon={<RefreshCw size={13} />}
                onClick={handleAutoGenerateCredentials}
                sx={{
                  textTransform: 'none',
                  fontWeight: 600,
                  fontSize: '0.75rem',
                  color: '#4F6CF8',
                  p: 0.5
                }}
              >
                Auto-Generate
              </Button>
            </Stack>

            <Stack spacing={1.5}>
              <TextField
                fullWidth
                size="small"
                label="Special Username"
                required
                value={formData.username}
                onChange={(e) => {
                  setFormData((prev) => ({ ...prev, username: e.target.value }));
                  if (formErrors.username)
                    setFormErrors((prev) => ({ ...prev, username: '' }));
                }}
                error={Boolean(formErrors.username)}
                helperText={formErrors.username}
                placeholder="e.g. aarav.s106"
                InputProps={{ sx: { fontFamily: 'monospace', bgcolor: '#fff' } }}
              />

              <TextField
                fullWidth
                size="small"
                label="Password"
                required
                type={showAddPassword ? 'text' : 'password'}
                value={formData.password}
                onChange={(e) => {
                  setFormData((prev) => ({ ...prev, password: e.target.value }));
                  if (formErrors.password)
                    setFormErrors((prev) => ({ ...prev, password: '' }));
                }}
                error={Boolean(formErrors.password)}
                helperText={formErrors.password}
                placeholder="Min. 6 characters"
                InputProps={{
                  sx: { fontFamily: 'monospace', bgcolor: '#fff' },
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        onClick={() => setShowAddPassword((prev) => !prev)}
                      >
                        {showAddPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </IconButton>
                    </InputAdornment>
                  )
                }}
              />
            </Stack>
          </Paper>
        </Stack>
      </DialogContent>

      <DialogActions
        sx={{ px: 3, py: 2, borderTop: '1px solid #F1F5F9', bgcolor: '#F8FAFC' }}
      >
        <Button
          onClick={() => setIsAddModalOpen(false)}
          variant="outlined"
          sx={{
            textTransform: 'none',
            fontWeight: 600,
            borderRadius: 2,
            color: '#475569',
            borderColor: '#E2E8F0',
            bgcolor: '#fff'
          }}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          variant="contained"
          startIcon={<Plus size={16} />}
          sx={{
            textTransform: 'none',
            fontWeight: 600,
            borderRadius: 2,
            bgcolor: '#4F6CF8',
            '&:hover': { bgcolor: '#405CE6' }
          }}
        >
          Add Employee
        </Button>
      </DialogActions>
    </form>
  </Dialog>

  {/* Employee Created Successfully Dialog */}
<Dialog
  open={Boolean(createdEmployee)}
  onClose={() => setCreatedEmployee(null)}
  maxWidth="sm"
  fullWidth
  PaperProps={{ sx: { borderRadius: 3 } }}
>
  {createdEmployee && (
    <>
      <DialogTitle sx={{ fontWeight: 700 }}>
        Employee Created Successfully!
      </DialogTitle>

      <DialogContent>
        <Alert severity="success" sx={{ mb: 2 }}>
          Employee account has been created successfully.
        </Alert>

        <Stack spacing={1}>
          <Typography><strong>Employee ID:</strong> {createdEmployee.id}</Typography>
          <Typography><strong>Name:</strong> {createdEmployee.name}</Typography>
          <Typography><strong>Designation:</strong> {createdEmployee.designation}</Typography>
          <Typography><strong>Email:</strong> {createdEmployee.email}</Typography>
          <Typography><strong>Phone:</strong> {createdEmployee.phone || 'Not provided'}</Typography>
          <Typography><strong>Username:</strong> {createdEmployee.username}</Typography>
          <Typography><strong>Password:</strong> {createdEmployee.password}</Typography>
          <Typography><strong>Status:</strong> {createdEmployee.status}</Typography>
          <Typography><strong>Joined Date:</strong> {createdEmployee.joinedDate}</Typography>
        </Stack>
      </DialogContent>

      <DialogActions sx={{ p: 2 }}>
        <Button
          variant="outlined"
          onClick={() => setCreatedEmployee(null)}
        >
          Close
        </Button>

        <Button
          variant="contained"
          startIcon={<Copy size={16} />}
          onClick={() =>
            handleCopy(
              `Employee Details

Employee ID: ${createdEmployee.id}
Name: ${createdEmployee.name}
Designation: ${createdEmployee.designation}
Email: ${createdEmployee.email}
Phone: ${createdEmployee.phone || 'Not provided'}
Username: ${createdEmployee.username}
Password: ${createdEmployee.password}
Status: ${createdEmployee.status}
Joined Date: ${createdEmployee.joinedDate}`,
              'all-employee-details',
              'Employee details'
            )
          }
          sx={{ bgcolor: '#4F6CF8', textTransform: 'none' }}
        >
          Copy All Employee Details
        </Button>
      </DialogActions>
    </>
  )}
</Dialog>

  {/* View Employee Dialog */}
  <Dialog
    open={Boolean(selectedEmployee)}
    onClose={() => setSelectedEmployeeId(null)}
    maxWidth="sm"
    fullWidth
    PaperProps={{ sx: { borderRadius: 3 } }}
  >
    {selectedEmployee && (
      <>
        <DialogTitle
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid #F1F5F9',
            py: 2,
            px: 3
          }}
        >
          <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
            <Avatar
              variant="rounded"
              sx={{
                width: 44,
                height: 44,
                borderRadius: 2.5,
                fontWeight: 700,
                fontSize: '0.9rem',
                bgcolor:
                  selectedEmployee.status === 'Banned'
                    ? '#FFE4E6'
                    : selectedEmployee.avatarBg,
                color:
                  selectedEmployee.status === 'Banned'
                    ? '#BE123C'
                    : selectedEmployee.avatarColor
              }}
            >
              {getInitials(selectedEmployee.name)}
            </Avatar>

            <Box sx={{ minWidth: 0 }}>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                <Typography variant="h6" sx={{ fontWeight: 700, color: '#0F172A' }}>
                  {selectedEmployee.name}
                </Typography>
                <Chip
                  size="small"
                  label={
                    <Stack direction="row" spacing={0.5} alignItems="center">
                      <Box
                        sx={{
                          width: 6,
                          height: 6,
                          borderRadius: '50%',
                          bgcolor:
                            selectedEmployee.status === 'Banned'
                              ? '#F43F5E'
                              : '#10B981'
                        }}
                      />
                      <span>{selectedEmployee.status}</span>
                    </Stack>
                  }
                  sx={{
                    height: 22,
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    bgcolor:
                      selectedEmployee.status === 'Banned' ? '#FFF1F2' : '#ECFDF5',
                    color:
                      selectedEmployee.status === 'Banned' ? '#BE123C' : '#047857',
                    border: '1px solid',
                    borderColor:
                      selectedEmployee.status === 'Banned' ? '#FECDD3' : '#A7F3D0'
                  }}
                />
              </Stack>

              <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.25 }}>
                <Typography
                  variant="caption"
                  sx={{
                    fontFamily: 'monospace',
                    fontWeight: 600,
                    bgcolor: '#F1F5F9',
                    color: '#475569',
                    px: 0.75,
                    py: 0.15,
                    borderRadius: 1
                  }}
                >
                  {selectedEmployee.id}
                </Typography>
                <Typography variant="caption" sx={{ color: '#64748B' }}>
                  {selectedEmployee.designation}
                </Typography>
              </Stack>
            </Box>
          </Stack>

          <IconButton onClick={() => setSelectedEmployeeId(null)} size="small">
            <X size={18} />
          </IconButton>
        </DialogTitle>

        <DialogContent sx={{ p: 3 }}>
          <Stack spacing={2.5}>
            {/* Status Banner */}
            {selectedEmployee.status === 'Banned' ? (
              <Alert
                severity="error"
                icon={<ShieldAlert size={18} />}
                sx={{ borderRadius: 2.5, fontSize: '0.75rem' }}
              >
                <strong>Account Access Revoked</strong> — This employee is currently banned
                and cannot log in or perform any actions until set to Active.
              </Alert>
            ) : (
              <Alert
                severity="success"
                icon={<ShieldCheck size={18} />}
                sx={{ borderRadius: 2.5, fontSize: '0.75rem' }}
              >
                Active access enabled. Employee can sign in and perform assigned tasks.
              </Alert>
            )}

            {/* Employee Details */}
            <Paper
              elevation={0}
              sx={{
                borderRadius: 2.5,
                bgcolor: '#F8FAFC',
                border: '1px solid #F1F5F9',
                overflow: 'hidden'
              }}
            >
              <Box
                sx={{
                  p: 1.75,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}
              >
                <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
                  <Mail size={16} color="#94A3B8" />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="caption" sx={{ color: '#94A3B8', display: 'block' }}>
                      Email ID
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#1E293B' }} noWrap>
                      {selectedEmployee.email}
                    </Typography>
                  </Box>
                </Stack>

                <IconButton
                  size="small"
                  onClick={() =>
                    handleCopy(selectedEmployee.email, 'dialog-email', 'Email ID')
                  }
                >
                  {copiedField === 'dialog-email' ? (
                    <Check size={15} color="#10B981" />
                  ) : (
                    <Copy size={15} color="#94A3B8" />
                  )}
                </IconButton>
              </Box>

              <Divider />

              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                divider={<Divider flexItem orientation="vertical" />}
              >
                <Box sx={{ p: 1.75, flex: 1, display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  <Phone size={16} color="#94A3B8" />
                  <Box>
                    <Typography variant="caption" sx={{ color: '#94A3B8', display: 'block' }}>
                      Phone
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#1E293B' }}>
                      {selectedEmployee.phone}
                    </Typography>
                  </Box>
                </Box>


                <Box sx={{ p: 1.75, flex: 1, display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  <Calendar size={16} color="#94A3B8" />
                  <Box>
                    <Typography variant="caption" sx={{ color: '#94A3B8', display: 'block' }}>
                      Joined Date
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#1E293B' }}>
                      {selectedEmployee.joinedDate}
                    </Typography>
                  </Box>
                </Box>
              </Stack>
            </Paper>

            {/* Special Login Credentials */}
            <Box>
              <Stack
                direction="row"
                alignItems="center"
                justifyContent="space-between"
                sx={{ mb: 1 }}
              >
                <Stack direction="row" spacing={0.75} alignItems="center">
                  <KeyRound size={14} color="#4F6CF8" />
                  <Typography
                    variant="caption"
                    sx={{
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      color: '#64748B'
                    }}
                  >
                    Special Login Credentials
                  </Typography>
                </Stack>

                {!isEditingCredentials && (
                  <Button
                    size="small"
                    onClick={() => {
                      setIsEditingCredentials(true);
                      setEditUsernameInput(selectedEmployee.username);
                      setEditPasswordInput(selectedEmployee.password);
                    }}
                    sx={{
                      textTransform: 'none',
                      fontWeight: 600,
                      fontSize: '0.75rem',
                      color: '#4F6CF8',
                      p: 0
                    }}
                  >
                    Update Credentials
                  </Button>
                )}
              </Stack>

              <Paper
                elevation={0}
                sx={{
                  p: 2,
                  borderRadius: 2.5,
                  bgcolor: 'rgba(238, 242, 255, 0.6)',
                  border: '1px solid #E0E7FF'
                }}
              >
                {isEditingCredentials ? (
                  <Stack spacing={1.5}>
                    <TextField
                      fullWidth
                      size="small"
                      label="Username"
                      value={editUsernameInput}
                      onChange={(e) => setEditUsernameInput(e.target.value)}
                      InputProps={{ sx: { fontFamily: 'monospace', bgcolor: '#fff' } }}
                    />

                    <Stack direction="row" spacing={1}>
                      <TextField
                        fullWidth
                        size="small"
                        label="Password"
                        value={editPasswordInput}
                        onChange={(e) => setEditPasswordInput(e.target.value)}
                        placeholder="Min. 6 characters"
                        InputProps={{ sx: { fontFamily: 'monospace', bgcolor: '#fff' } }}
                      />
                      <Tooltip title="Generate strong password">
                        <IconButton
                          onClick={() => setEditPasswordInput(generateStrongPassword())}
                          sx={{
                            border: '1px solid #C7D2FE',
                            bgcolor: '#fff',
                            borderRadius: 2,
                            color: '#4F6CF8'
                          }}
                        >
                          <RefreshCw size={16} />
                        </IconButton>
                      </Tooltip>
                    </Stack>

                    <Stack direction="row" spacing={1} justifyContent="flex-end">
                      <Button
                        size="small"
                        onClick={() => setIsEditingCredentials(false)}
                        sx={{ textTransform: 'none', color: '#475569' }}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="small"
                        variant="contained"
                        onClick={handleUpdateCredentials}
                        disabled={
                          !editUsernameInput.trim() || editPasswordInput.trim().length < 6
                        }
                        sx={{
                          textTransform: 'none',
                          fontWeight: 600,
                          bgcolor: '#4F6CF8',
                          '&:hover': { bgcolor: '#405CE6' }
                        }}
                      >
                        Save Credentials
                      </Button>
                    </Stack>
                  </Stack>
                ) : (
                  <Stack spacing={1.5}>
                    <Box>
                      <Typography
                        variant="caption"
                        sx={{ fontWeight: 600, color: '#312E81', display: 'block', mb: 0.5 }}
                      >
                        Username
                      </Typography>
                      <Paper
                        elevation={0}
                        sx={{
                          px: 1.5,
                          py: 0.75,
                          borderRadius: 2,
                          border: '1px solid #E0E7FF',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between'
                        }}
                      >
                        <Typography variant="body2" sx={{ fontFamily: 'monospace' }}>
                          {selectedEmployee.username}
                        </Typography>
                        <IconButton
                          size="small"
                          onClick={() =>
                            handleCopy(selectedEmployee.username, 'dialog-user', 'Username')
                          }
                        >
                          {copiedField === 'dialog-user' ? (
                            <Check size={15} color="#10B981" />
                          ) : (
                            <Copy size={15} color="#94A3B8" />
                          )}
                        </IconButton>
                      </Paper>
                    </Box>

                    <Box>
                      <Typography
                        variant="caption"
                        sx={{ fontWeight: 600, color: '#312E81', display: 'block', mb: 0.5 }}
                      >
                        Password
                      </Typography>
                      <Paper
                        elevation={0}
                        sx={{
                          px: 1.5,
                          py: 0.75,
                          borderRadius: 2,
                          border: '1px solid #E0E7FF',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between'
                        }}
                      >
                        <Typography variant="body2" sx={{ fontFamily: 'monospace' }}>
                          {showDialogPassword
                            ? selectedEmployee.password
                            : '••••••••••••'}
                        </Typography>
                        <Stack direction="row" spacing={0.25}>
                          <IconButton
                            size="small"
                            onClick={() => setShowDialogPassword((prev) => !prev)}
                          >
                            {showDialogPassword ? (
                              <EyeOff size={15} color="#64748B" />
                            ) : (
                              <Eye size={15} color="#64748B" />
                            )}
                          </IconButton>
                          <IconButton
                            size="small"
                            onClick={() =>
                              handleCopy(selectedEmployee.password, 'dialog-pass', 'Password')
                            }
                          >
                            {copiedField === 'dialog-pass' ? (
                              <Check size={15} color="#10B981" />
                            ) : (
                              <Copy size={15} color="#94A3B8" />
                            )}
                          </IconButton>
                        </Stack>
                      </Paper>
                    </Box>
                  </Stack>
                )}
              </Paper>
            </Box>
          </Stack>
        </DialogContent>

        <DialogActions
          sx={{ px: 3, py: 2, borderTop: '1px solid #F1F5F9', bgcolor: '#F8FAFC' }}
        >
          <Button
            variant="outlined"
            onClick={() => setSelectedEmployeeId(null)}
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              borderRadius: 2,
              color: '#475569',
              borderColor: '#E2E8F0',
              bgcolor: '#fff'
            }}
          >
            Close
          </Button>
          <Button
            variant="contained"
            startIcon={
              selectedEmployee.status === 'Banned' ? (
                <UserCheck size={16} />
              ) : (
                <Ban size={16} />
              )
            }
            onClick={() => triggerStatusChange(selectedEmployee)}
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              borderRadius: 2,
              bgcolor: selectedEmployee.status === 'Banned' ? '#059669' : '#E11D48',
              '&:hover': {
                bgcolor: selectedEmployee.status === 'Banned' ? '#047857' : '#BE123C'
              }
            }}
          >
            {selectedEmployee.status === 'Banned' ? 'Set Active' : 'Ban Employee'}
          </Button>
          <Button
  variant="outlined"
  startIcon={
    copiedField === 'all-view-employee-details'
      ? <Check size={16} />
      : <Copy size={16} />
  }
  onClick={handleCopyAllEmployeeDetails}
  sx={{
    textTransform: 'none',
    fontWeight: 600,
    borderRadius: 2,
    color: '#4F6CF8',
    borderColor: '#C7D2FE',
    bgcolor: '#EEF2FF',
    '&:hover': {
      bgcolor: '#E0E7FF',
      borderColor: '#A5B4FC'
    }
  }}
>
  {copiedField === 'all-view-employee-details'
    ? 'Copied!'
    : 'Copy All Details'}
</Button>
        </DialogActions>
      </>
    )}
  </Dialog>

  {/* Confirm Ban / Set Active Dialog */}
  <Dialog
    open={Boolean(confirmAction)}
    onClose={() => setConfirmAction(null)}
    maxWidth="xs"
    fullWidth
    PaperProps={{ sx: { borderRadius: 3 } }}
  >
    {confirmAction && (
      <>
        <DialogContent sx={{ p: 3 }}>
          <Stack direction="row" spacing={1.5} alignItems="flex-start">
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: 2.5,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                bgcolor:
                  confirmAction.targetStatus === 'Banned' ? '#FFE4E6' : '#D1FAE5',
                color:
                  confirmAction.targetStatus === 'Banned' ? '#E11D48' : '#059669'
              }}
            >
              <AlertTriangle size={20} />
            </Box>

            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, color: '#0F172A' }}>
                {confirmAction.targetStatus === 'Banned'
                  ? 'Ban Employee?'
                  : 'Set Employee Active?'}
              </Typography>
              <Typography
                variant="caption"
                sx={{ color: '#64748B', display: 'block', mt: 0.5, lineHeight: 1.5 }}
              >
                {confirmAction.targetStatus === 'Banned'
                  ? `Are you sure you want to ban ${confirmAction.employee.name}? They will immediately lose access.`
                  : `Restore portal access for ${confirmAction.employee.name}? They will be able to sign in again.`}
              </Typography>
            </Box>
          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button
            variant="outlined"
            onClick={() => setConfirmAction(null)}
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              borderRadius: 2,
              color: '#475569',
              borderColor: '#E2E8F0'
            }}
          >
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={executeStatusChange}
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              borderRadius: 2,
              bgcolor:
                confirmAction.targetStatus === 'Banned' ? '#E11D48' : '#059669',
              '&:hover': {
                bgcolor:
                  confirmAction.targetStatus === 'Banned' ? '#BE123C' : '#047857'
              }
            }}
          >
            {confirmAction.targetStatus === 'Banned' ? 'Confirm Ban' : 'Set Active'}
          </Button>
        </DialogActions>
      </>
    )}
  </Dialog>

  {/* Snackbar Toast Notification */}
  <Snackbar
    open={Boolean(toast)}
    autoHideDuration={5000}
    onClose={() => setToast(null)}
    anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
  >
    {toast ? (
      <Alert
        severity={toast.type}
        onClose={() => setToast(null)}
        sx={{
          borderRadius: 2.5,
          boxShadow: '0 10px 25px rgba(15, 23, 42, 0.12)',
          alignItems: 'flex-start'
        }}
      >
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {toast.message}
        </Typography>
        {toast.subtext && (
          <Typography
            variant="caption"
            sx={{ fontFamily: 'monospace', display: 'block', mt: 0.25 }}
          >
            {toast.subtext}
          </Typography>
        )}
      </Alert>
    ) : undefined}
  </Snackbar>
</Box>
  </Box>
);
}
