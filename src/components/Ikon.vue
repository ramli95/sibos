<script setup>
// Ikon Lucide berdasarkan nama. Hanya ikon yang didaftarkan di sini yang ikut dibundel.
import {
  LayoutDashboard, ClipboardList, ShoppingCart, ReceiptText, BookOpenText, FileBarChart, ArrowRightLeft, Boxes,
  IdCard, Users, Wallet, FileSignature, TrendingUp, Database, Store, BookMarked, Tags, Mailbox, FileUp, History,
  Settings, School, Image, UserCheck, UsersRound, Printer, PrinterCheck, SlidersHorizontal, HardDrive, ShieldCheck, Stamp, Handshake, PackageCheck,
  Bell, BellRing, Sun, Moon, Monitor, LogOut, Menu, X, ChevronDown, ChevronRight, Lock, User, Eye, EyeOff, KeyRound,
  Mail, Info, Sparkles, CircleCheck, TriangleAlert, Download, Upload, Search, Plus, CloudUpload, WifiOff,
  FileSpreadsheet, Construction, ArrowLeft, CalendarDays, Banknote, PiggyBank, Building2, Smartphone, RefreshCw, RefreshCcw,
  UserPlus, Copy, UserCog, Power, Repeat, ArrowDown, CircleAlert, Link,
  Pencil, Trash2, Save, Filter, ListChecks, FileDown, Phone, Landmark, BadgeCheck, CircleX, ArrowRight, Table2, Columns3, Wand2, UserRound, HeartHandshake, Briefcase, ScrollText, SkipForward, Clock, ChevronLeft,
  PanelLeftClose, PanelLeftOpen, Pin, PinOff, FileText, Expand, Type, Bold, ArrowUp, ImagePlus, Globe, Frame,
  ChartPie, ListTree, Layers, GitCompareArrows, FileCheck, FilePen, ShoppingBag, Cpu, Library, Scale, Gauge, ChartColumn, Sigma, Calculator, Coins, Percent, ArrowDownUp, Minus, Undo2, MoveRight, BookCopy, Hammer, FileStack, FolderTree, ChevronsUpDown, ChevronsDownUp, Equal, TrendingDown, Target, Wrench, CalendarRange, Flag, BadgeAlert, SearchX, Grid3x3, CopyCheck, Activity, UtensilsCrossed, Bus, Package, Ellipsis, Archive, CalendarPlus, Camera, CirclePlus, ExternalLink, Hash, HandCoins, Scissors, CalendarCheck, FileSearch, DatabaseZap, ArrowDownLeft, ArrowUpRight, Unlink, Ban, LockOpen, Check, RotateCcw, LogIn, Minimize2, Maximize2, GripVertical, ArrowDownWideNarrow, ArrowUpNarrowWide, MessageSquareWarning, ArrowDownAZ, ArrowDownZA, FileX, Star, Flower2, UserPen, ScanEye, Baby, FileCheck2, Italic, Strikethrough, Code, List, Quote, FileBadge, Car, Paperclip, Zap,
  ClipboardCheck, ClipboardCopy, QrCode, DoorOpen, Warehouse, PackagePlus, PackageMinus, CircleHelp, Route, Compass, MapPin, Lightbulb, Play, Tag, Armchair, PackageSearch, CalendarClock, Split, ListOrdered, MousePointerClick, Footprints, ShieldAlert, Award, Barcode, Eraser, FolderOpen, LayoutGrid, Rows3, ImageDown,
  Megaphone, Presentation, Send, MessageCircle, MessageSquareText, NotebookPen, LockKeyhole, Files, Timer, UserMinus, Sheet, CopyPlus, ListX, Square, SquareCheck, BookUser, CalendarSync,
  ShoppingBasket, ChevronsDown, Receipt, BadgeDollarSign, CircleDollarSign, Contact, ListTodo, Gift, HandHeart, Vault, WalletCards, NotebookTabs, CheckCheck, Inbox, HandHelping, FolderKanban, BookCheck, Hourglass, GlobeLock, ArrowLeftRight, PartyPopper, ClipboardPaste, FilePlus2, FolderPlus, GraduationCap, ListPlus, MailOpen, Mails, PenLine, StickyNote, Link2Off,
  UserSearch, Underline, IndentDecrease, IndentIncrease, AlignLeft, AlignCenter, AlignJustify, Redo2, RemoveFormatting, Omega, Images, FileUser, Fullscreen, StretchHorizontal,
  ChevronUp, FileKey,
  WandSparkles, FolderCheck,
  Mic, Ticket, Fingerprint,
  BadgePercent, ScanSearch, Link2, SquareCheckBig, CloudAlert, RotateCw, Combine,
} from 'lucide-vue-next'

const DAFTAR = {
  BadgePercent, ScanSearch, Link2, SquareCheckBig, CloudAlert, RotateCw, Combine,
  LayoutDashboard, ClipboardList, ShoppingCart, ReceiptText, BookOpenText, FileBarChart, ArrowRightLeft, Boxes,
  IdCard, Users, Wallet, FileSignature, TrendingUp, Database, Store, BookMarked, Tags, Mailbox, FileUp, History,
  Settings, School, Image, UserCheck, UsersRound, Printer, PrinterCheck, SlidersHorizontal, HardDrive, ShieldCheck, Stamp, Handshake, PackageCheck,
  Bell, BellRing, Sun, Moon, Monitor, LogOut, Menu, X, ChevronDown, ChevronRight, Lock, User, Eye, EyeOff, KeyRound,
  Mail, Info, Sparkles, CircleCheck, TriangleAlert, Download, Upload, Search, Plus, CloudUpload, WifiOff,
  FileSpreadsheet, Construction, ArrowLeft, CalendarDays, Banknote, PiggyBank, Building2, Smartphone, RefreshCw, RefreshCcw,
  UserPlus, Copy, UserCog, Power, Repeat, ArrowDown, CircleAlert, Link,
  Pencil, Trash2, Save, Filter, ListChecks, FileDown, Phone, Landmark, BadgeCheck, CircleX, ArrowRight, Table2, Columns3, Wand2, UserRound, HeartHandshake, Briefcase, ScrollText, SkipForward, Clock, ChevronLeft,
  PanelLeftClose, PanelLeftOpen, Pin, PinOff, FileText, Expand, Type, Bold, ArrowUp, ImagePlus, Globe, Frame,
  ChartPie, ListTree, Layers, GitCompareArrows, FileCheck, FilePen, ShoppingBag, Cpu, Library, Scale, Gauge, ChartColumn, Sigma, Calculator, Coins, Percent, ArrowDownUp, Minus, Undo2, MoveRight, BookCopy, Hammer, FileStack, FolderTree, ChevronsUpDown, ChevronsDownUp, Equal, TrendingDown, Target, Wrench, CalendarRange, Flag, BadgeAlert, SearchX, Grid3x3, CopyCheck, Activity, UtensilsCrossed, Bus, Package, Ellipsis, Archive, CalendarPlus, Camera, CirclePlus, ExternalLink, Hash, HandCoins, Scissors, CalendarCheck, FileSearch, DatabaseZap, ArrowDownLeft, ArrowUpRight, Unlink, Ban, LockOpen, Check, RotateCcw, LogIn, Minimize2, Maximize2, GripVertical, ArrowDownWideNarrow, ArrowUpNarrowWide, MessageSquareWarning, ArrowDownAZ, ArrowDownZA, FileX, Star, Flower2, UserPen, ScanEye, Baby, FileCheck2, Italic, Strikethrough, Code, List, Quote, FileBadge, Car, Paperclip, Zap,
  ClipboardCheck, ClipboardCopy, QrCode, DoorOpen, Warehouse, PackagePlus, PackageMinus, CircleHelp, Route, Compass, MapPin, Lightbulb, Play, Tag, Armchair, PackageSearch, CalendarClock, Split, ListOrdered, MousePointerClick, Footprints, ShieldAlert, Award, Barcode, Eraser, FolderOpen, LayoutGrid, Rows3, ImageDown,
  Megaphone, Presentation, Send, MessageCircle, MessageSquareText, NotebookPen, LockKeyhole, Files, Timer, UserMinus, Sheet, CopyPlus, ListX, Square, SquareCheck, BookUser, CalendarSync,
  ShoppingBasket, ChevronsDown, Receipt, BadgeDollarSign, CircleDollarSign, Contact, ListTodo, Gift, HandHeart, Vault, WalletCards, NotebookTabs, CheckCheck, Inbox, HandHelping, FolderKanban, BookCheck, Hourglass, GlobeLock, ArrowLeftRight, PartyPopper, ClipboardPaste, FilePlus2, FolderPlus, GraduationCap, ListPlus, MailOpen, Mails, PenLine, StickyNote, Link2Off,
  UserSearch, Underline, IndentDecrease, IndentIncrease, AlignLeft, AlignCenter, AlignJustify, Redo2, RemoveFormatting, Omega, Images, FileUser, Fullscreen, StretchHorizontal,
  ChevronUp, FileKey,
  WandSparkles, FolderCheck,
  Mic, Ticket, Fingerprint,
}

const props = defineProps({ nama: { type: String, required: true }, ukuran: { type: [Number, String], default: 18 } })
</script>

<template>
  <component :is="DAFTAR[props.nama] || Info" :size="Number(props.ukuran)" :stroke-width="2" aria-hidden="true" class="shrink-0" />
</template>
