import {
  Atom,
  BookOpen,
  Calculator,
  Compass,
  Globe,
  Landmark,
  Languages,
  Shield,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react';
import { SubjectInfo } from '../types/game';

interface SubjectIconProps {
  iconKey: SubjectInfo['iconKey'];
  className?: string;
}

export function SubjectIcon({ iconKey, className = 'w-5 h-5' }: SubjectIconProps) {
  switch (iconKey) {
    case 'shield':
      return <Shield className={className} />;
    case 'landmark':
      return <Landmark className={className} />;
    case 'calculator':
      return <Calculator className={className} />;
    case 'book':
      return <BookOpen className={className} />;
    case 'languages':
      return <Languages className={className} />;
    case 'globe':
      return <Globe className={className} />;
    case 'atom':
      return <Atom className={className} />;
    case 'trending':
      return <TrendingUp className={className} />;
    case 'users':
      return <Users className={className} />;
    case 'compass':
      return <Compass className={className} />;
    case 'trophy':
      return <Trophy className={className} />;
  }
}
