import { assetUrl } from '#platform';

// Ruta relativa a fextension/assets/ -> URL servible en cada plataforma
const asset = (p) => assetUrl('assets/' + p);

// Temas predeterminados (fuente única: la extensión, el auto-tema y el userscript importan de aquí)
export const PREDEFINED_THEMES = {
    default: {
        name: 'Family guy claro (default)',
        images: {
            background: asset('default/peterIRL.png'),
            navbarBg: asset('default/giggity.png'),
            calendarBg: "https://raw.githubusercontent.com/carmoran0/carmoran0.github.io/refs/heads/main/images/gatos.gif",
            tarjeta: asset('default/peter.jpg'),
            iconoPDF: asset('default/PETERRRRR.png'),
            logo: asset('mooodle.png'),
            userProfile: 'https://www.thispersondoesnotexist.com/',
            screamer1:'https://raw.githubusercontent.com/carmoran0/carmoran0.github.io/refs/heads/main/images/screamer1.jpeg'
        },
        fontFamily: 'Comic Sans MS',
        navbarColor: '#213C70',
            features: {
            enableBackgroundImages: true,
            enableImageReplacements: true,
            enableHideElements: true,
            enableCustomParagraph: true,
            enableCustomFont: true,
            enableOneko: true
        }
    },
        dark: {
        name: 'Family guy oscuro',
        images: {
            background: asset('dark/background.png'),
            navbarBg: asset('dark/clevnavb.jpeg'),
            calendarBg: asset('dark/calendar.png'),
            tarjeta: asset('dark/cocje.png'),
            iconoPDF: asset('dark/pdf.png'),
            logo: asset('mooodle.png'),
            userProfile: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&h=150&fit=crop&crop=face',
            screamer1: ''
        },
        fontFamily: 'Comic Sans MS',
        navbarColor: '#2c3e50',
        features: {
            enableBackgroundImages: true,
            enableImageReplacements: true,
            enableHideElements: true,
            enableCustomParagraph: true,
            enableCustomFont: true,
            enableOneko: false
        }
    },
    moodle: {
        name: 'Moodle Base',
        images: {
            background: '',
            navbarBg: '',
            calendarBg: '',
            tarjeta: '',
            iconoPDF: '',
            logo: '',
            userProfile: '',
            screamer1: ''
        },
        fontFamily: '',
        navbarColor: '#213C70',
        features: {
            enableBackgroundImages: false,
            enableImageReplacements: false,
            enableHideElements: false,
            enableCustomParagraph: true,
            enableCustomFont: false,
            enableOneko: false
        }
    },
    'bar-atrio': {
        name: 'bar atrio',
        images: {
            background: asset('atrio/cocteles.png'),
            navbarBg: '',
            calendarBg: '',
            tarjeta: '',
            iconoPDF: asset('atrio/chupitos.png'),
            logo: asset('atrio/logo.png'),
            userProfile: '',
            screamer1: ''
        },
        fontFamily: '',
        navbarColor: '#702121',
        features: {
            enableBackgroundImages: true,
            enableImageReplacements: true,
            enableHideElements: true,
            enableCustomParagraph: true,
            enableCustomFont: false,
            enableOneko: true
        }
    },
    'vaca': {
        name: 'vaca',
        images: {
            background: asset('vaca/vacapatin.jpeg'),
            navbarBg: asset('vaca/navbar.jpeg'),
            calendarBg: '',
            tarjeta: '',
            iconoPDF: '',
            logo: asset('vaca/logo.JPG'),
            userProfile: '',
            screamer1: ''
        },
        fontFamily: '',
        navbarColor: '#213C70',
        features: {
            enableBackgroundImages: true,
            enableImageReplacements: true,
            enableHideElements: true,
            enableCustomParagraph: true,
            enableCustomFont: true,
            enableOneko: true
        }
    },
    'psoe': {
        name: 'psoe',
        images: {
            background: asset('pesoe/background.png'),
            navbarBg: '',
            calendarBg: '',
            tarjeta: asset('pesoe/fondo.jpeg'),
            iconoPDF: 'https://s1.qwant.com/thumbr/474x474/3/3/1a5ac4a6d12c5508b4d3b67e84487120de463b4ab4c1e5dd307a887c3556f6/OIP.k0deVH9kL4UdzKpGOPX3qwHaHa.jpg?u=https%3A%2F%2Ftse4.explicit.bing.net%2Fth%2Fid%2FOIP.k0deVH9kL4UdzKpGOPX3qwHaHa%3Fcb%3D12%26pid%3DApi&q=0&b=1&p=0&a=0',
            logo: asset('pesoe/aragon_horizontal-linea-blanco.png'),
            userProfile: 'https://s1.qwant.com/thumbr/474x474/3/3/1a5ac4a6d12c5508b4d3b67e84487120de463b4ab4c1e5dd307a887c3556f6/OIP.k0deVH9kL4UdzKpGOPX3qwHaHa.jpg?u=https%3A%2F%2Ftse4.explicit.bing.net%2Fth%2Fid%2FOIP.k0deVH9kL4UdzKpGOPX3qwHaHa%3Fcb%3D12%26pid%3DApi&q=0&b=1&p=0&a=0',
            screamer1: ''
        },
        fontFamily: '',
        navbarColor: '#E20025',
        features: {
            enableBackgroundImages: true,
            enableImageReplacements: true,
            enableHideElements: true,
            enableCustomParagraph: true,
            enableCustomFont: true,
            enableOneko: true
        }
    },
    'boykisser': {
        name: 'boykisser',
        images: {
            background: asset('boykisser/navbar.gif'),
            navbarBg: asset('boykisser/navbar.jpeg'),
            calendarBg: '',
            tarjeta: '',
            iconoPDF: '',
            logo: asset('boykisser/logo.jpeg'),
            userProfile: '',
            screamer1: ''
        },
        fontFamily: '',
        navbarColor: '',
        features: {
            enableBackgroundImages: true,
            enableImageReplacements: true,
            enableHideElements: true,
            enableCustomParagraph: true,
            enableCustomFont: true,
            enableOneko: true
        }   
    },
    'hatsune-miku': {
        name: 'hatsune miku',
        images: {
            background: asset('miku/background.jpeg'),
            navbarBg: '',
            calendarBg: '',
            tarjeta: '',
            iconoPDF: '',
            logo: asset('miku/logo.svg'),
            userProfile: asset('miku/pfp.jpeg'),
            screamer1: ''
        },
        fontFamily: '',
        navbarColor: '#86CECB',
        features: {
            enableBackgroundImages: true,
            enableImageReplacements: true,
            enableHideElements: true,
            enableCustomParagraph: true,
            enableCustomFont: true,
            enableOneko: true
        }
    },
    'doctor-house': {
        name: 'doctor house',
        images: {
            background: asset('house/background.png'),
            navbarBg: asset('house/navbar.jpeg'),
            calendarBg: asset('house/calendar.jpeg'),
            tarjeta: '',
            iconoPDF: '',
            logo: asset('house/logo.jpeg'),
            userProfile: asset('house/pfp.jpeg'),
            screamer1: ''
        },
        fontFamily: '',
        navbarColor: '#213C70',
        features: {
            enableBackgroundImages: true,
            enableImageReplacements: true,
            enableHideElements: true,
            enableCustomParagraph: true,
            enableCustomFont: true,
            enableOneko: true
        }
    },
    'breaking-bad': {
        name: 'breaking bad',
        images: {
            background: asset('breakingbad/fondo.png'),
            navbarBg: asset('breakingbad/navbar.png'),
            calendarBg: '',
            tarjeta: asset('breakingbad/tarjeta.png'),
            iconoPDF: asset('breakingbad/pdf.png'),
            logo: asset('breakingbad/logo.svg'),
            userProfile: asset('breakingbad/pfp.png'),
            screamer1: ''
        },
        fontFamily: '',
        navbarColor: '#213C70',
        features: {
            enableBackgroundImages: true,
            enableImageReplacements: true,
            enableHideElements: true,
            enableCustomParagraph: true,
            enableCustomFont: true,
            enableOneko: true
        }
    },
    'smiling-friends': {
        name: 'smiling friends',
        images: {
            background: asset('smiling/fondo.gif'),
            navbarBg: asset('smiling/navbar.png'),
            calendarBg: '',
            tarjeta: asset('smiling/tarjeta.png'),
            iconoPDF: '',
            logo: asset('smiling/logo.png'),
            userProfile: '',
            screamer1: ''
        },
        fontFamily: '',
        navbarColor: '',
        features: {
            enableBackgroundImages: true,
            enableImageReplacements: true,
            enableHideElements: true,
            enableCustomParagraph: true,
            enableCustomFont: true,
            enableOneko: true
        }
    },
    'rick-morty-irl': {
        name: 'rick y morty irl',
        images: {
            background: asset('rym/fondo.png'),
            navbarBg: asset('rym/navbar.png'),
            calendarBg: '',
            tarjeta: '',
            iconoPDF: '',
            logo: asset('rym/logo.png'),
            userProfile: asset('rym/rickkkk.png'),
            screamer1: ''
        },
        fontFamily: '',
        navbarColor: '',
        features: {
            enableBackgroundImages: true,
            enableImageReplacements: true,
            enableHideElements: true,
            enableCustomParagraph: true,
            enableCustomFont: true,
            enableOneko: true
        }
    },
    'pipotam': {
        name: 'pipotam',
        images: {
            background: asset('pipotam/fondo.gif'),
            navbarBg: asset('pipotam/navbar.png'),
            calendarBg: asset('pipotam/fondo.gif'),
            tarjeta: asset('pipotam/fondo.gif'),
            iconoPDF: asset('pipotam/fondo.gif'),
            logo: asset('pipotam/logo.gif'),
            userProfile:asset('pipotam/fondo.gif'),
            screamer1: asset('pipotam/fondo.gif')
        },
        fontFamily: '',
        navbarColor: '',
        features: {
            enableBackgroundImages: true,
            enableImageReplacements: true,
            enableHideElements: true,
            enableCustomParagraph: true,
            enableCustomFont: true,
            enableOneko: true
        }
    },
    'whatsapp': {
        name: 'whatsapp',
        images: {
            background: '',
            navbarBg: '',
            calendarBg: '',
            tarjeta: '',
            iconoPDF: '',
            logo: asset('whatsapp/Digital_Inline_White.svg'),
            userProfile: '',
            screamer1: ''
        },
        fontFamily: '',
        navbarColor: '#25D366',
        features: {
            enableBackgroundImages: true,
            enableImageReplacements: true,
            enableHideElements: true,
            enableCustomParagraph: true,
            enableCustomFont: true,
            enableOneko: true
        }
    },
    'frutiger-aero': {
        name: 'frutiger aero',
        images: {
            background: asset('aero/fondo.svg'),
            navbarBg: '',
            calendarBg: '',
            tarjeta: asset('aero/tarjeta.jpg'),
            iconoPDF: asset('aero/pdf.svg'),
            logo: asset('aero/logo.svg'),
            userProfile: asset('aero/pfp.svg'),
            screamer1: ''
        },
        fontFamily: 'Segoe UI',
        navbarColor: '#0F6CBD',
        features: {
            enableBackgroundImages: true,
            enableImageReplacements: true,
            enableHideElements: true,
            enableCustomParagraph: true,
            enableCustomFont: true,
            enableOneko: true
        }
    },
    'dark-aero': {
        name: 'dark aero',
        images: {
            background: asset('dark-aero/fondo.svg'),
            navbarBg: '',
            calendarBg: '',
            tarjeta: asset('dark-aero/tarjeta.jpg'),
            iconoPDF: asset('dark-aero/pdf.svg'),
            logo: asset('dark-aero/logo.svg'),
            userProfile: asset('dark-aero/pfp.svg'),
            screamer1: ''
        },
        fontFamily: 'Segoe UI',
        navbarColor: '#0B1626',
        features: {
            enableBackgroundImages: true,
            enableImageReplacements: true,
            enableHideElements: true,
            enableCustomParagraph: true,
            enableCustomFont: true,
            enableOneko: true
        }
    },
    'evil-aero': {
        name: 'evil aero',
        images: {
            background: asset('evil-aero/fondo.svg'),
            navbarBg: '',
            calendarBg: '',
            tarjeta: asset('evil-aero/tarjeta.svg'),
            iconoPDF: asset('evil-aero/pdf.svg'),
            logo: asset('evil-aero/logo.svg'),
            userProfile: asset('evil-aero/pfp.svg'),
            screamer1: ''
        },
        fontFamily: 'Segoe UI',
        navbarColor: '#3A0505',
        features: {
            enableBackgroundImages: true,
            enableImageReplacements: true,
            enableHideElements: true,
            enableCustomParagraph: true,
            enableCustomFont: true,
            enableOneko: true
        }
    },
};

// Tema aleatorio para el auto-tema (sin 'moodle', que es el aspecto original)
export function randomTheme() {
    const keys = Object.keys(PREDEFINED_THEMES).filter((k) => k !== 'moodle');
    const key = keys[Math.floor(Math.random() * keys.length)];
    return { key, theme: PREDEFINED_THEMES[key] };
}

// Config con el tema aplicado (solo en memoria). Los temas solo traen los interruptores visuales:
// esos mandan; los demás (Novedades, Buscador) se conservan.
export function withTheme(config, key, theme) {
    return {
        ...config,
        selectedTheme: key,
        images: { ...theme.images },
        fontFamily: theme.fontFamily,
        navbarColor: theme.navbarColor,
        features: { ...config.features, ...theme.features }
    };
}
