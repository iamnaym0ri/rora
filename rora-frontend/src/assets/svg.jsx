import {CircleUserRound, Settings2, GalleryVertical, MessageCircleMore, TextSearch, Pencil, Search, Sparkle, ArrowLeft, EllipsisVertical, ChevronDown, Dot, X, LogOut, Image, SquarePlay, SquareUserRound, MessageCirclePlus, Plus, MessageSquareTextIcon} from "lucide-react";
import { Heart, MessageCircle, Send, ChevronLeft, ChevronRight, ChartNoAxesColumn, Sparkles, EyeOff, Star, Eye, Check, Bell, MoveDiagonal, Trash2, Crown, UserMinus, UserPlus, Lock, Paperclip } from "lucide-react";

export  function ProfileIconS() {
  return <CircleUserRound size={30} color="#fff" />;
}

export function UserI({ size }) {
  return <CircleUserRound size={size || 18} color="#fff" />;
}

export  function PersonalS({ size }) {
    return <GalleryVertical size={size || 30} color="#fff" />;
}

export  function MessageS({ size }) {
    return <MessageCircleMore size={size || 30} color="#fff" />;
}

export  function OverviewS({ size }) {
    return <TextSearch size={size || 30} color="#fff" />;
}

export function PencilIcon() {
    return <Pencil size={15} color="#fff" />
}

export function Settings() {
    return <Settings2 size={25} color="#fff" />
}

export function SearchIcon() {
    return <Search size={20} color="#fff" />
}

export function SparkleIcon({ size }) {
    return <Sparkle size={size || 30} color="#fff" />
}

export function Back({size}){
    return <ArrowLeft size={size || 45} color="#fff" />
}

export function Elipse(){
    return <EllipsisVertical size={20} color="#fff" />
}

export function ChevronDownI(){
    return <ChevronDown size={15} color="#fff" />
}

export function DotI({size, color}){
    return <Dot size={size || 20} color={color ? "rgb(207, 20, 20)" : ""} />
}

export function XI({size}){
    return <X size={size || 35} color="#ffffffff" />
}

export function Xt(){
    return <X size={25} color="#ffffffff" />
}

export function LogOutIcon(){
    return <LogOut size={17} color="#ff0000ff" />
}

export function ImageI(){
    return <Image size={25} color="#ffffffff" />
}

export function VideoI(){
    return <SquarePlay size={25} color="#ffffffff" />
}

export function TagI(){
    return <SquareUserRound size={25} color="#ffffffff" />
}

export function PostI(){
    return <Plus size={25} color="#ffffffff" />
}

export function TweetI(){
    return <MessageCirclePlus size={25} color="#ffffffff" />
}

export function TweetsI(){
    return <MessageSquareTextIcon size={25} color="#ffffffff" />
}

export function HeartI({ filled , liked, size, likedColor, unlikedColor }) {
  const active = !!(filled || liked);
  const onColor = likedColor || "#ff0000ff";
  const offColor = unlikedColor || "#ffffffff";
  return (
    <Heart
      size={size || 23}
      stroke={active ? onColor : offColor}
      fill={active ? onColor : "none"}
    />
  );
}

export function SendI({size}){
    return <Send size={size || 23} color="#ffffffff" />
}

export function CommentI({size}){
    return <MessageCircle size={size || 23} color="#ffffffff" />
}

export function LeftI({size}){
    return <ChevronLeft size={size || 25} color="#ffffffff" />
}

export function RightI({size}){
    return <ChevronRight size={size || 25} color="#ffffffff" />
}

export function ActivityI(){
    return <ChartNoAxesColumn size={25} color="#ffffffff" />
}

export function SparklesI({ size }){
    return <Sparkles size={size || 18} color="#ffffffff" />
}

export function EyeOffI({size}){
    return <EyeOff size={size || 25} color="#ffffffff" />
}

export function StarI({ filled, size }) {
  return (
    <Star
      size={size || 25}
      stroke={filled ? "#f5a623" : "#ffffff"}
      fill={filled ? "#f5a623" : "none"}
    />
  );
}

export function EyeI({size}){
    return <Eye size={size || 25} color="#ffffffff" />
}

export function CheckI({size}){
    return <Check size={size || 25} color="#ffffffff" />
}

export function BellI({size}){
    return <Bell size={size || 25} color="#ffffffff" />
}

export function FullI({size}){
    return <MoveDiagonal size={size || 25} color="#ffffffff" />
}

export function TrashI({size}){
    return <Trash2 size={size || 25} color="#ffffffff" />
}

export function CrownI({ size }) {
  return <Crown size={size || 13} color="#f5c842" fill="#f5c842" />;
}

export function FollowI({ size }) {
  return <UserPlus size={size || 13}  />;
}

export function UnfollowI({ size }) {
  return <UserMinus size={size || 13}  />;
}

export function PrivateI({ size }) {
  return <Lock size={size || 13}  />;
}

export function FileI({ size }) {
  return <Paperclip size={size || 13}  />;
}
