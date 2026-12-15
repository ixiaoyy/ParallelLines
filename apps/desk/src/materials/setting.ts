import Empty from './Empty/setting'
import Clock from './Clock/setting'
import Search from './Search/setting'
import Collection from './Collection/setting'
import TodoList from './TodoList/setting'
import CountDown from './CountDown/setting'
import Day from './Day/setting'
import Editor from './Editor/setting'
import Bookmark from './Bookmark/setting'
import SlackCountdown from '@/parallellines/materials/SlackCountdown/setting'
import EventCountdown from '@/parallellines/materials/EventCountdown/setting'
import AiSearch from '@/parallellines/materials/AiSearch/setting'
import WeatherCard from '@/parallellines/materials/WeatherCard/setting'
import AlarmTimer from '@/parallellines/materials/AlarmTimer/setting'
import DailyNonogram from '@/parallellines/materials/DailyNonogram/setting'
import WorldWindow from '@/parallellines/materials/WorldWindow/setting'
import GameLibrary from '@/parallellines/materials/GameLibrary/setting'
import CircleHot from '@/parallellines/materials/CircleHot/setting'
import TimestampConverter from '@/parallellines/materials/TimestampConverter/setting'
import JsonFormatter from '@/parallellines/materials/JsonFormatter/setting'
import HotBoard from '@/parallellines/materials/HotBoard/setting'
import QuickPlayGames from '@/parallellines/materials/QuickPlayGames/setting'

const Setting: Record<string, ComponentSetting> = {
  Empty,
  Clock,
  SlackCountdown,
  EventCountdown,
  AiSearch,
  WeatherCard,
  AlarmTimer,
  DailyNonogram,
  WorldWindow,
  GameLibrary,
  CircleHot,
  TimestampConverter,
  JsonFormatter,
  HotBoard,
  QuickPlayGames,
  Search,
  Collection,
  TodoList,
  CountDown,
  Day,
  Editor,
  Bookmark,
}

export default Setting
