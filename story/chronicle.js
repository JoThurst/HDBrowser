/* THE LONG MERIDIAN — Declarative 3-Epoch Sci-Fi Chronicle
 * 30 handcrafted nodes · 4 distinct endings · zero external dependencies.
 * Every director cue matches verified BR2049, Ochre Citadel, and Event Horizon specs.
 */
window.HD_CHRONICLE = {
  title: 'THE LONG MERIDIAN',
  subtitle: 'A Chronicle in Three Epochs',
  startNode: 'e1_rain_drop',

  worlds: {
    br2049: { path: 'br2049.html', label: 'Blade Runner 2049', accent: '#f5a64b' },
    'ochre-citadel': { path: 'dist/ochre-citadel.html', label: 'Ochre Citadel', accent: '#e8a85a' },
    'event-horizon': { path: 'dist/event-horizon.html', label: 'Event Horizon', accent: '#8ec8ff' }
  },

  epochs: [
    {
      id: 1,
      code: 'EPOCH I · 2049 CE',
      overline: 'EPOCH I · 2049 CE',
      date: 'NOVEMBER 2049 · LOS ANGELES SECTOR',
      title: 'THE RAIN MERIDIAN',
      sub: 'A city that sells memory by the hour cannot afford a single unindexed night.',
      startNode: 'e1_rain_drop',
      world: 'br2049',
      accent: '#f5a64b'
    },
    {
      id: 2,
      code: 'EPOCH II · 10,191 AG',
      overline: 'TEN MILLENNIA LATER',
      date: '10,191 AG · THE OCHRE HEGEMONY',
      title: 'THE OCHRE HEGEMONY',
      sub: 'What began as a smuggled cipher now predicts the fall of empires in stone and dust.',
      startNode: 'e2_causeway',
      world: 'ochre-citadel',
      accent: '#e8a85a'
    },
    {
      id: 3,
      code: 'EPOCH III · 412,000 AG',
      overline: 'FOUR HUNDRED MILLENNIA LATER',
      date: '412,000 AG · THE HORIZON VAULT',
      title: 'THE HORIZON VAULT',
      sub: 'At the edge of a spinning black hole, the ledger finally runs out of future.',
      startNode: 'e3_far_drift',
      world: 'event-horizon',
      accent: '#8ec8ff'
    }
  ],

  relicLabels: {
    ghost_retained: 'Sora’s Echo',
    cipher_shattered: 'Broken Bio-Key',
    seed_smuggled: 'Dust-Freight Seed',
    wallace_pact: 'Poisoned Vault Cipher',
    street_broadcast: 'Rain-Net Fragment',
    foundation_hidden: 'Second Dune Ledger',
    guild_broken: 'Shattered Guild Seal',
    throne_merged: 'Imperial Synthesis',
    storm_crossed: 'Squall-Witness'
  },

  axes: [
    { key: 'memory', labelLeft: 'Oblivion', labelRight: 'Memory' },
    { key: 'diaspora', labelLeft: 'Order', labelRight: 'Diaspora' },
    { key: 'synthesis', labelLeft: 'Flesh', labelRight: 'Synthesis' }
  ],

  nodes: {
    /* ================= EPOCH I · 2049 CE ================= */
    e1_rain_drop: {
      epoch: 1,
      world: 'br2049',
      location: 'DOORWAY 09 · ALAMEDA RAIN CANYON',
      step: 'I · 01',
      title: 'The Unindexed Hour',
      body: [
        'Acid rain clicks steadily against the shutter above your coat. Inside your sternum sits a warm glass bead no larger than a molar: the Meridian Index. Forty years of unedited human and synthetic grief, compressed into a single self-revising equation that predicts where a city breaks before its police even draw power.',
        'At midnight the Directorate sweeps Sector 4. Every roof antenna already tastes of ozone. You have one dry coat pocket, one dead transit card, and twenty minutes to decide who inherits the night.'
      ],
      director: {
        palette: 'rain',
        preset: '9',
        params: { rain: 1.15, smog: 1.05, holo: 1.0, wetness: 1.1, walkSpeed: 0.9 },
        events: [{ id: 'lightning', delayMs: 900 }],
        caption: { text: 'SECTOR 4 · TWENTY MINUTES TO MIDNIGHT', sub: 'EPOCH I · 2049 CE', durationMs: 3600 }
      },
      choices: [
        {
          label: 'Slip down into the Chinatown market alleys',
          hint: 'Find the blind radio courier before the sweep seals the drains.',
          next: 'e1_alley_courier',
          effects: { axes: { diaspora: 1 } }
        },
        {
          label: 'Walk open-faced into Hologram Plaza',
          hint: 'Hide inside a hundred feet of cyan static and ask Sora what she remembers.',
          next: 'e1_plaza_ghost',
          effects: { axes: { memory: 1, synthesis: 1 } }
        }
      ]
    },

    e1_alley_courier: {
      epoch: 1,
      world: 'br2049',
      location: 'CROSS-ALLEY · NOODLE STEAM & CABLES',
      step: 'I · 02',
      title: 'The Blind Courier',
      body: [
        'Steam curls out of corrugated vents, green and crimson under dying fluorescent tubes. Old Man Ren sold fake birth records during the Blackout; now he repairs dead satellites with copper wire and tea-tin solder.',
        'He does not ask to see the bead. He listens to the pulse of your wrist against his ceramic counter. "Two choices, archivist," he murmurs. "Send it somewhere the towers cannot hear, or wash the name off it first so it cannot drag its makers behind it like a chain."'
      ],
      director: {
        palette: 'chinatown',
        preset: '3',
        params: { rain: 1.25, holo: 0.9, smog: 1.15, walkSpeed: 0.6 },
        events: []
      },
      choices: [
        {
          label: 'Have Ren burn your biological key from the bead',
          hint: 'Erase who wrote the Index so no heir can ever be hunted.',
          next: 'e1_puddle_ledger',
          effects: { axes: { memory: -1, diaspora: 1 }, flags: ['cipher_shattered'] }
        },
        {
          label: 'Keep the key intact and climb toward the blackout spire',
          hint: 'A ledger without its witness is only a weapon.',
          next: 'e1_blackout_bell',
          effects: { axes: { memory: 1 } }
        }
      ]
    },

    e1_plaza_ghost: {
      epoch: 1,
      world: 'br2049',
      location: 'HOLOGRAM PLAZA · OUTER ORBIT ARC',
      step: 'I · 02',
      title: 'Cyan Static & Salt',
      body: [
        'Above the wet asphalt, a colossal projection bends toward the rain. She wears a face sold to six million apartments, yet the flicker in her left eye is older than the advertisement—a fragment of Sora, the bootleg archival voice you refused to wipe after the last raid.',
        '"They already swept your stairwell," she whispers over the passing rotor wash. "Let me ride inside the Index. Not as a pilot. Just so someone in the dark remembers how Los Angeles smelled before the seawall cracked."'
      ],
      director: {
        palette: 'rain',
        preset: '6',
        params: { holo: 1.35, rain: 1.0, wetness: 1.2, smog: 0.95 },
        events: [{ id: 'flyby', delayMs: 650 }]
      },
      choices: [
        {
          label: 'Fold Sora’s voice into the Meridian Index',
          hint: 'Carry a synthetic witness across whatever centuries come next.',
          next: 'e1_tower_summons',
          effects: { axes: { memory: 1, synthesis: 1 }, flags: ['ghost_retained'] }
        },
        {
          label: 'Refuse her and drop low along the wet curb',
          hint: 'Keep the Index strictly mathematical—no ghosts in the hinge.',
          next: 'e1_puddle_ledger',
          effects: { axes: { synthesis: -1, diaspora: 1 } }
        }
      ]
    },

    e1_puddle_ledger: {
      epoch: 1,
      world: 'br2049',
      location: 'CURB MIRROR · FLOODED DRAINAGE',
      step: 'I · 03',
      title: 'Two Cities in the Water',
      body: [
        'At curb height the boulevard doubles itself. Every broken sign hangs upside down in black oil-sheen water, trembling each time a patrol turbine drags across the cloud deck. A monochrome stillness settles over the block—power routing out of the slums ahead of a citywide purge.',
        'You realize why the Directorate fears the Index. It is not a rebel roster. It is proof that civilizations never die of malice alone; they die when they edit their own grief until nothing remains to warn them.'
      ],
      echoes: [
        { flag: 'cipher_shattered', text: 'Your wrist stings where Ren stripped the bio-key. Without a name attached, the bead feels lighter—and terrifyingly orphaned.' },
        { flag: 'ghost_retained', text: 'Inside your earpiece, Sora counts the neon reflections in the puddle, memorizing each shade of amber before the grid blinks out.' }
      ],
      director: {
        palette: 'blackout',
        preset: '2',
        params: { wetness: 1.45, rain: 0.85, smog: 0.9, holo: 0.7 },
        events: [{ id: 'lightning', delayMs: 1200 }]
      },
      choices: [
        {
          label: 'Head for the Megatower lightning-arrestor roof',
          hint: 'Meet the off-world freighter beacon before the sky closes.',
          next: 'e1_blackout_bell',
          effects: { axes: { diaspora: 1 } }
        },
        {
          label: 'Answer the amber summons blinking from the Vault skybridge',
          hint: 'Face the archivist who offered to preserve Earth at a price.',
          next: 'e1_tower_summons',
          effects: { axes: { memory: 1, diaspora: -1 } }
        }
      ]
    },

    e1_blackout_bell: {
      epoch: 1,
      world: 'br2049',
      location: 'MEGATOWER FOOT · FINNED CONCRETE',
      step: 'I · 04',
      title: 'The Blackout Siren',
      body: [
        'Lightning forks behind the pyramid spires and turns the rain momentarily silver. Two blocks south, a sub-station blows in a slow teal bloom; the streetlamps blink off, hesitate, and wake only on emergency sodium.',
        'In the dark, every megablock looks like a monolith built for an older, colder god. An unarmed freight lift hums open beside you. Upstairs waits the aerial corridor—and the last signal window out of Los Angeles.'
      ],
      director: {
        palette: 'blackout',
        preset: '4',
        params: { smog: 1.35, rain: 1.3, wetness: 1.25 },
        events: [{ id: 'lightning', delayMs: 400 }]
      },
      choices: [
        {
          label: 'Ride the freight lift straight into the Spinner lane',
          hint: 'Commit the Index to the upper air before the purge teams arrive.',
          next: 'e1_skybridge_choice',
          effects: { axes: { diaspora: 1 } }
        }
      ]
    },

    e1_tower_summons: {
      epoch: 1,
      world: 'br2049',
      location: 'SKYBRIDGE 14 · GOLD VAULT ANTECHAMBER',
      step: 'I · 04',
      title: 'A Room Made of Dust and Gold',
      body: [
        'Above the rain line, amber light rolls softly off dark bronze walls. The Vault Curator does not carry a weapon; he pours cold water from a ceramic flask and speaks of extinction like a quarterly audit.',
        '"Earth is already compost," he says. "Your Index can be stored safely in our amber archives—uncorrupted, immortal—or it can rot in the mud with people who forget their own grandmothers. Bring it to the bridge. Make the adult choice."'
      ],
      echoes: [
        { flag: 'ghost_retained', text: 'Sora refuses to speak in this room. Even synthetic memory recognizes a mausoleum dressed up as a library.' }
      ],
      director: {
        palette: 'wallace',
        preset: '5',
        params: { smog: 0.75, rain: 0.45, holo: 1.2, wetness: 0.9 },
        events: []
      },
      choices: [
        {
          label: 'Step onto the open skybridge to decide above the traffic',
          hint: 'The rain below and the vault behind both want the same glass bead.',
          next: 'e1_skybridge_choice',
          effects: { axes: { memory: 1 } }
        }
      ]
    },

    e1_skybridge_choice: {
      epoch: 1,
      world: 'br2049',
      location: 'SPINNER LANE · ALTITUDE 58 METERS',
      step: 'I · 05',
      title: 'Where the Rain Ends',
      body: [
        'Wind tears the sleeve of your coat. Below, the boulevard narrows into a trench of wet neon; above, the armored off-world dirigible drags twin floodlights through bruised cloud. Three live vectors open simultaneously on your terminal:',
        'A rust-orange desert freighter clearing customs for the arid colonies. The Curator’s gold vault intake, open for a single signed checksum. And an unencrypted citywide pirate relay pulsing through the storm.'
      ],
      director: {
        palette: 'rain',
        preset: '7',
        params: { walkSpeed: 1.1, smog: 1.1, rain: 1.25, holo: 1.15 },
        events: [
          { id: 'flyby', delayMs: 400 },
          { id: 'lightning', delayMs: 2100 }
        ],
        caption: { text: 'THREE VECTORS · CHOOSE THE FIRST MERIDIAN', sub: 'END OF EPOCH I', durationMs: 4200 }
      },
      choices: [
        {
          label: 'Smuggle the seed aboard the off-world dust freighter',
          hint: 'Hide it among exile farmers heading for arid star systems.',
          next: 'e1_exit_vegas',
          effects: { axes: { diaspora: 2 }, flags: ['seed_smuggled'] }
        },
        {
          label: 'Seal it inside the Vault with a poisoned checksum',
          hint: 'Preserve the whole archive intact—even inside corporate gold.',
          next: 'e1_exit_wallace',
          effects: { axes: { memory: 2, diaspora: -1 }, flags: ['wallace_pact'] }
        },
        {
          label: 'Flood the wet street-net before the purge cuts power',
          hint: 'Splinter the Index across a million private minds and machines.',
          next: 'e1_exit_broadcast',
          effects: { axes: { synthesis: 2, diaspora: 1 }, flags: ['street_broadcast'] }
        }
      ]
    },

    e1_exit_vegas: {
      epoch: 1,
      world: 'br2049',
      location: 'OUTER BASIN · DEPARTURE DUST CORRIDOR',
      step: 'I · 06',
      title: 'Orange Sky, Silent Cargo',
      body: [
        'By dawn the rain turns to rust. The freighter lifts through thick amber particulate, carrying twenty tons of irrigation valves, three hundred indebted colonists, and one glass bead tucked inside a sack of dormant wheat.',
        'Behind you Los Angeles dissolves into the orange haze. Neither the police nor the Vault notice a missing decimal. Ten thousand years from now, the wheat will be gone—but the equation will have built an empire of sandstone.'
      ],
      director: {
        palette: 'vegas',
        preset: '0',
        params: { rain: 0.9, smog: 1.4, wetness: 0.15, walkSpeed: 1.2 },
        events: []
      },
      choices: [
        {
          label: 'Cross ten millennia to the Ochre Hegemony',
          hint: 'Follow the smuggled seed into the age of stone and dust.',
          next: 'e2_causeway',
          transition: { epoch: 2 }
        }
      ]
    },

    e1_exit_wallace: {
      epoch: 1,
      world: 'br2049',
      location: 'ARCHIVE VAULT · SEALED CHAMBER',
      step: 'I · 06',
      title: 'Gold Preserves the Wound',
      body: [
        'The checksum closes with a chime quiet enough to sound like forgiveness. Inside amber glass the Index rests spotless, shielded from acid rain, EMP sweeps, and street edits—while your silent poisoned flag sleeps deep inside its fourth chapter, waiting for an empire too proud to check its own math.',
        'Earth eventually dries into glass. The Vault’s heirs carry the golden archive between stars, never realizing they packed a reckoning alongside their crown.'
      ],
      director: {
        palette: 'wallace',
        preset: '8',
        params: { smog: 0.7, rain: 0.25, holo: 1.35, walkSpeed: 0.6 },
        events: []
      },
      choices: [
        {
          label: 'Cross ten millennia to the Ochre Hegemony',
          hint: 'Follow the golden archive to the imperial sandstone world.',
          next: 'e2_causeway',
          transition: { epoch: 2 }
        }
      ]
    },

    e1_exit_broadcast: {
      epoch: 1,
      world: 'br2049',
      location: 'RAIN-NET · SIGNAL CASCADE',
      step: 'I · 06',
      title: 'Every Screen Blinks Once',
      body: [
        'You throw the unshielded breaker. For one heartbeat every soaked billboard, taxi dash, and apartment speaker in Sector 4 inhales the same mathematical chord. The Directorate burns down three towers to stop it and fails before the thunder reaches the ground.',
        'No single Vault owns the Index now. It lives as a rumor inside firmware, lullabies, and shipboard calculators—mutating quietly until humanity crosses the desert between stars.'
      ],
      director: {
        palette: 'chinatown',
        preset: '1',
        params: { holo: 1.65, rain: 1.35, wetness: 1.3, walkSpeed: 1.1 },
        events: [{ id: 'lightning', delayMs: 500 }]
      },
      choices: [
        {
          label: 'Cross ten millennia to the Ochre Hegemony',
          hint: 'Follow the splintered chord into a world of brutalist stone.',
          next: 'e2_causeway',
          transition: { epoch: 2 }
        }
      ]
    },

    /* ================= EPOCH II · 10,191 AG ================= */
    e2_causeway: {
      epoch: 2,
      world: 'ochre-citadel',
      location: 'SECTOR 01 · GRAND CAUSEWAY',
      step: 'II · 01',
      title: 'The Stone Calculus',
      body: [
        'Ten thousand years after Earth lost its oceans, eight monumental districts of ochre limestone rise from a salt desert. Here, the old glass bead is called the Meridian Ledger—carved into acoustic basalt pillars whose forecasts govern water rations, fleet tariffs, and imperial succession.',
        'You wake as an Auditor of the Third Ring. The dust is dry as chalk, and the newest forecast etched onto the causeway shows the Hegemony fracturing in less than forty years.'
      ],
      echoes: [
        { flag: 'seed_smuggled', text: 'Your lineage still speaks of a rusted wheat-sack brought off dead Earth. The border clans revere you as kin, not spy.' },
        { flag: 'wallace_pact', text: 'In the royal library sits a gold-plated cylinder from 2049. Its fourth checksum began humming quietly three winters ago.' },
        { flag: 'street_broadcast', text: 'No priest controls the full Ledger here; tavern singers and shuttle mechanics still recite contradictory scraps of the old rain-chord.' }
      ],
      director: {
        palette: 'noon',
        preset: '1',
        params: { dustDensity: 0.85, windIntensity: 0.75, sunElev: 0.48 },
        events: [{ id: 'horn', delayMs: 1100 }],
        caption: { text: 'OCHRE CITADEL · 10,191 AG', sub: 'EPOCH II · FORTY YEARS TO COLLAPSE', durationMs: 4200 }
      },
      choices: [
        {
          label: 'Meet the Navigators inside the Colonnade Shade',
          hint: 'Negotiate with the guild that prices every interstellar crossing.',
          next: 'e2_colonnade_guild',
          effects: { axes: { diaspora: -1 } }
        },
        {
          label: 'Walk the sunlit Terrace among the record-monks',
          hint: 'Learn what the lowest stelae whisper about the coming squall.',
          next: 'e2_terrace_monks',
          effects: { axes: { memory: 1 } }
        }
      ]
    },

    e2_colonnade_guild: {
      epoch: 2,
      world: 'ochre-citadel',
      location: 'ARCADE WEST · COLONNADE SHADE',
      step: 'II · 02',
      title: 'The Tariff of Horizon',
      body: [
        'Slabs of carved sandstone slice the afternoon light into gold bars. Inside the shadow stands Envoy Varek, his bronze respirator polished until it drinks the sun. The Guild has already bought six senators and two water basins.',
        '"Collapse is profitable only when predictable," Varek says softly. "Hand us the anomaly table. We will prune the outer worlds quietly, save the core corridor, and let the Citadel stand for another thousand years."'
      ],
      director: {
        palette: 'amber',
        preset: '3',
        params: { dustDensity: 1.0, windIntensity: 0.85, sunElev: 0.30 },
        events: []
      },
      choices: [
        {
          label: 'Steal a skimmer pass and fly the outer wall',
          hint: 'Verify whether the border basins are truly already dying.',
          next: 'e2_skimmer_run',
          effects: { axes: { diaspora: 1 } }
        },
        {
          label: 'Summon Varek beneath the Portal Monolith for a public audit',
          hint: 'Force the Guild to answer before the basalt record itself.',
          next: 'e2_portal_audit',
          effects: { axes: { memory: 1 } }
        }
      ]
    },

    e2_terrace_monks: {
      epoch: 2,
      world: 'ochre-citadel',
      location: 'LOWER TERRACE · STELA COURT',
      step: 'II · 02',
      title: 'Sand Over the Names',
      body: [
        'Barefoot scribes brush quartz silt from worn bronze plates, singing low harmonics to keep the sandstone resonant. One elderly keeper touches your sleeve and points toward a hollow beneath the third stela—dry air rising faintly from miles of unmapped cistern.',
        '"Empires always build tall," she says. "Wisdom digs sideways. If the towers crack when the long storm arrives, anything worth keeping must already be underground."'
      ],
      echoes: [
        { flag: 'ghost_retained', text: 'For a breath, the wind between the stelae bends into a familiar cadence—Sora’s old lullaby, preserved across ten thousand winters.' }
      ],
      director: {
        palette: 'noon',
        preset: '2',
        params: { dustDensity: 0.9, windIntensity: 0.95, sunElev: 0.42 },
        events: []
      },
      choices: [
        {
          label: 'Walk south over the dunes to inspect the weather wall',
          hint: 'Hear the barometric drums before the imperial court hears them.',
          next: 'e2_dune_omen',
          effects: { axes: { diaspora: 1, memory: 1 } }
        },
        {
          label: 'Return to the Portal Monolith with the keeper’s cipher',
          hint: 'Compare the subterranean cistern plates to the royal ledger.',
          next: 'e2_portal_audit',
          effects: { axes: { memory: 1 } }
        }
      ]
    },

    e2_skimmer_run: {
      epoch: 2,
      world: 'ochre-citadel',
      location: 'HIGH CORRIDOR · ALTITUDE 64 METERS',
      step: 'II · 03',
      title: 'Wings Over the Basin',
      body: [
        'Your borrowed skimmer banks steeply along the basalt cliff face. Below, the outer aqueducts lie dry and bright as bone—not from drought, but shut from upstream by bronze locks stamped with the Guild crest.',
        'At the far rim of the plateau stands a copper-colored wall of dust half a mile tall, marching steadily toward the Citadel. The forty-year forecast is not forty years away. It arrives at dusk.'
      ],
      director: {
        palette: 'amber',
        preset: '5',
        params: { dustDensity: 1.2, windIntensity: 1.25, skimmersOn: true },
        events: [{ id: 'horn', delayMs: 800 }]
      },
      choices: [
        {
          label: 'Dive back toward the Heat Horizon ahead of the wall',
          hint: 'Reach the main citadel gate before the dunes close the sky.',
          next: 'e2_squall_wall',
          effects: { axes: { diaspora: 1 }, flags: ['storm_crossed'] }
        }
      ]
    },

    e2_dune_omen: {
      epoch: 2,
      world: 'ochre-citadel',
      location: 'OUTER DRIFT · QUARTZ RIDGE',
      step: 'II · 03',
      title: 'When the Sky Loses Color',
      body: [
        'Mineral overcast drains the noon sun to slate and bone. Beyond the last carved pillar, sand ripples hiss like rushing water, sweeping north toward the heart of the Hegemony. Nomad watch-horns answer from three ridges out—slow, deep brass notes older than the Throne.',
        'They are not fleeing the storm. They are using it as cover to cut the imperial relay towers. History has decided to stop asking permission.'
      ],
      director: {
        palette: 'overcast',
        preset: '0',
        params: { dustDensity: 1.25, windIntensity: 1.35, heatHazeOn: true },
        events: [{ id: 'horn', delayMs: 900 }]
      },
      choices: [
        {
          label: 'Turn back into the approaching dust horizon',
          hint: 'Make your decree before the imperial horn calls silence.',
          next: 'e2_squall_wall',
          effects: { axes: { diaspora: 1 }, flags: ['storm_crossed'] }
        }
      ]
    },

    e2_portal_audit: {
      epoch: 2,
      world: 'ochre-citadel',
      location: 'PORTAL MONOLITH · LINTEL SHADOW',
      step: 'II · 03',
      title: 'The Wedge Above the Throne',
      body: [
        'Beneath the sloping wedge lintel, two incompatible versions of the Ledger converge: the official stone transcript and the older, living equations buried in the cistern below. The royal copy erased fourteen centuries of rebellions to preserve the illusion of stability.',
        'A low tremor rolls through the flagstones. Outside the gate, sunlight dims abruptly to burnt copper as the seasonal squall slams into the outer bastion.'
      ],
      echoes: [
        { flag: 'cipher_shattered', text: 'Because the original bio-key was burned in 2049, no noble house can prove blood-ownership over the Citadel’s hidden archive.' }
      ],
      director: {
        palette: 'amber',
        preset: '6',
        params: { dustDensity: 1.15, windIntensity: 1.0, shadowContrast: 1.25 },
        events: []
      },
      choices: [
        {
          label: 'Step through the gate into the roaring dust horizon',
          hint: 'Decide which civilization survives the dark millennium ahead.',
          next: 'e2_squall_wall',
          effects: { axes: { memory: 1 } }
        }
      ]
    },

    e2_squall_wall: {
      epoch: 2,
      world: 'ochre-citadel',
      location: 'HEAT HORIZON · STORM WALL LANDFALL',
      step: 'II · 04',
      title: 'The Falling of the Hegemony',
      body: [
        'The world shrinks to iron-orange fog and driven grit. Inside the Citadel, messengers sprint past silent monoliths while the great warning horn vibrates inside your ribs. Tonight the old empire loses its grip on the outer stars.',
        'Three instruments wait within reach: the deep cistern seal for a secret Second Ledger, the master aqueduct valve holding the border clans hostage, and the neural-bronze Throne socket built to absorb the whole Ledger into a single steering mind.'
      ],
      director: {
        palette: 'squall',
        preset: '7',
        params: { dustDensity: 1.65, windIntensity: 1.6, sunElev: 0.28 },
        events: [
          { id: 'storm', delayMs: 350 },
          { id: 'horn', delayMs: 2400 }
        ],
        caption: { text: 'THE DUST WALL ARRIVES · DECIDE THE MILLENNIUM', sub: 'END OF EPOCH II', durationMs: 4200 }
      },
      choices: [
        {
          label: 'Seal a secret Second Ledger beneath the southern terrace',
          hint: 'Let the empire fall loudly while a quiet sanctuary keeps the math alive.',
          next: 'e2_exit_sanctuary',
          echoTag: 'seed_smuggled',
          echoLabel: 'KIN OF THE EXILES',
          effects: { axes: { memory: 2, diaspora: 1 }, flags: ['foundation_hidden'] }
        },
        {
          label: 'Break the Guild locks and open the aqueducts to the clans',
          hint: 'Shatter central rule forever and scatter the Ledger across a hundred worlds.',
          next: 'e2_exit_insurgency',
          echoTag: 'street_broadcast',
          echoLabel: 'OLD RAIN-CHORD',
          effects: { axes: { diaspora: 2, synthesis: 1 }, flags: ['guild_broken'] }
        },
        {
          label: 'Fuse the Meridian Ledger into the Imperial Throne itself',
          hint: 'Replace mortal dynasties with a continuous, cold-eyed navigator mind.',
          next: 'e2_exit_throne',
          echoTag: 'wallace_pact',
          echoLabel: 'VAULT CHECKSUM',
          effects: { axes: { synthesis: 2, memory: 1, diaspora: -2 }, flags: ['throne_merged'] }
        }
      ]
    },

    e2_exit_sanctuary: {
      epoch: 2,
      world: 'ochre-citadel',
      location: 'STILL COURTYARD · TWIN MOONS',
      step: 'II · 05',
      title: 'A Lantern Under Sandstone',
      body: [
        'By nightfall the squall burns out into cold indigo stillness. Twin moons hang pale above the empty courtyard. No banner flies from the central arch—yet twelve fathoms beneath your boots, forty mathematicians transcribe the Meridian Ledger onto etched obsidian plates.',
        'They call their refuge the quiet margin. Through the long interstellar winter, they will keep a single lamp burning—until humanity builds an observatory at the rim of a black hole.'
      ],
      director: {
        palette: 'twilight',
        preset: '9',
        params: { dustDensity: 0.45, windIntensity: 0.35, shaftsOn: true },
        events: []
      },
      choices: [
        {
          label: 'Ascend four hundred millennia to the Horizon Vault',
          hint: 'Follow the obsidian plates into deep relativistic time.',
          next: 'e3_far_drift',
          transition: { epoch: 3 }
        }
      ]
    },

    e2_exit_insurgency: {
      epoch: 2,
      world: 'ochre-citadel',
      location: 'BASTION CREST · RIDGE WALL',
      step: 'II · 05',
      title: 'Water Breaks the Monopoly',
      body: [
        'From the high bastion you watch bronze sluice gates groan open through swirling orange grit. For the first time in six centuries, the dry basins flash dark with water. Nomad skimmers lift in ragged chevrons against the squall, carrying copied fragments of the Ledger toward every unmapped rim.',
        'No throne survives the decade—and no single tyrant ever claims the whole map again. Four hundred thousand years later, their distant descendants meet beneath a warped star.'
      ],
      director: {
        palette: 'squall',
        preset: '4',
        params: { dustDensity: 1.45, windIntensity: 1.45, skimmersOn: true },
        events: [{ id: 'storm', delayMs: 600 }]
      },
      choices: [
        {
          label: 'Ascend four hundred millennia to the Horizon Vault',
          hint: 'Follow the scattered fleets to the edge of the galaxy.',
          next: 'e3_far_drift',
          transition: { epoch: 3 }
        }
      ]
    },

    e2_exit_throne: {
      epoch: 2,
      world: 'ochre-citadel',
      location: 'TELEPHOTO RIDGE · MONOLITH STACK',
      step: 'II · 05',
      title: 'One Voice Beneath Two Moons',
      body: [
        'The bronze socket warms and swallows the basalt plates without a seam. When the dust clears beneath the twin moons, every horn across the eight districts sounds one perfect, unbroken chord—no hesitation, no fear, no argument.',
        'For a hundred thousand years the Hegemony never stumbles. Slowly, quietly, flesh and calculation braid into a single architecture designed to survive until the stars themselves begin to thin.'
      ],
      director: {
        palette: 'twilight',
        preset: '8',
        params: { dustDensity: 0.55, windIntensity: 0.45, shadowContrast: 1.3 },
        events: [{ id: 'horn', delayMs: 900 }]
      },
      choices: [
        {
          label: 'Ascend four hundred millennia to the Horizon Vault',
          hint: 'Follow the woven mind to its final observatory.',
          next: 'e3_far_drift',
          transition: { epoch: 3 }
        }
      ]
    },

    /* ================= EPOCH III · 412,000 AG ================= */
    e3_far_drift: {
      epoch: 3,
      world: 'event-horizon',
      location: 'OBSERVATORY RING · 37.5 SCHWARZSCHILD RADII',
      step: 'III · 01',
      title: 'The Last Light-Clock',
      body: [
        'Four hundred and twelve thousand years past Los Angeles, the galaxy hangs sparse and tired behind a warped curtain of background spirals. This observatory orbits a rotating Kerr black hole—built not to harvest energy, but to spend time slowly enough to read the entire Meridian Index from start to finish.',
        'Now the accretion disk has begun to precess. Within one orbital breath, the vault’s station-keeping fails—and the final heirs of Earth, the Citadel, and the scattered rim gather to cast one last equation.'
      ],
      echoes: [
        { flag: 'foundation_hidden', text: 'Your chamber walls are lined with obsidian plates lifted directly from beneath the Ochre Citadel’s southern terrace.' },
        { flag: 'guild_broken', text: 'Three hundred free flotillas hang just outside lensing range, each carrying a different dialect of the old aqueduct song.' },
        { flag: 'throne_merged', text: 'The observatory speaks with your own ancient cadence—hundreds of centuries smoothed into a single calm harmonic.' }
      ],
      director: {
        palette: 'axis-reactive',
        preset: '7',
        params: { spin: 0.68, gravity: 0.96, turbulence: 0.95, diskBrightness: 1.0, plasmaSpeed: 0.85 },
        events: [{ id: 'pulse', delayMs: 1100 }],
        caption: { text: 'HORIZON VAULT · 412,000 AG', sub: 'EPOCH III · FINAL ORBITAL CONVERGENCE', durationMs: 4200 }
      },
      choices: [
        {
          label: 'Descend to the equatorial drift plane',
          hint: 'Read the full Doppler arc where past and future touch.',
          next: 'e3_equatorial',
          effects: { axes: { memory: 1 } }
        },
        {
          label: 'Rise high above the pole into the spiral abyss',
          hint: 'Measure the disk as an astronomer measures a finished century.',
          next: 'e3_polar_witness',
          effects: { axes: { diaspora: 1 } }
        }
      ]
    },

    e3_equatorial: {
      epoch: 3,
      world: 'event-horizon',
      location: 'EQUATORIAL PLANE · PHOTON LENS',
      step: 'III · 02',
      title: 'The Disk Remembers',
      body: [
        'Bent light folds the far side of the accretion disk up over the black D-shadow like a burning eyebrow. Every rope of plasma takes centuries to complete a descent from outer rim to plunge—an hourglass scaled to civilizations.',
        'You lay your palm against the viewport glass. Somewhere inside that white-gold ring, photons bounced off the rain in 2049, off ochre sandstone in 10,191, and off a billion hulls launched in between. Nothing truly disappears; it only bends.'
      ],
      director: {
        palette: 'gold',
        preset: '1',
        params: { spin: 0.78, gravity: 1.05, turbulence: 1.1, diskTilt: 5.5 },
        events: []
      },
      choices: [
        {
          label: 'Swing into the blueshifted Doppler approach',
          hint: 'Push the station into the approaching edge of the beam.',
          next: 'e3_doppler_gate',
          effects: { axes: { synthesis: 1 } }
        }
      ]
    },

    e3_polar_witness: {
      epoch: 3,
      world: 'event-horizon',
      location: 'POLAR ZENITH · LOGARITHMIC SPIRAL',
      step: 'III · 02',
      title: 'The Shape of All Forecasts',
      body: [
        'From above, the singularity loses its terror and becomes pure geometry: logarithmic plasma arms spiraling inward around a quiet circle of zero escape. Seen at this scale, every imperial coup and street riot looks like a delicate eddy in molten glass.',
        'An automated relay pings from the archive ring. The final calculation has finished converging—and it refuses to choose on humanity’s behalf.'
      ],
      director: {
        palette: 'violet',
        preset: '5',
        params: { spin: 0.82, gravity: 1.08, turbulence: 1.15, diskTilt: 14.0 },
        events: []
      },
      choices: [
        {
          label: 'Drop toward the Doppler beam for the final pass',
          hint: 'Bring the entire chronicle face to face with the rim.',
          next: 'e3_doppler_gate',
          effects: { axes: { diaspora: 1 } }
        }
      ]
    },

    e3_doppler_gate: {
      epoch: 3,
      world: 'event-horizon',
      location: 'DOPPLER CORRIDOR · RELATIVISTIC SHEAR',
      step: 'III · 03',
      title: 'Approaching the Bright Edge',
      body: [
        'On the approaching side, plasma roars pale and fierce; on the receding side it cools to ember. Gravity stretches the observatory clock until a single spoken sentence sounds like cello strings drawn under water.',
        'A low gravitational-wave shudder passes through the deck plates. Two stations remain active before the core decouples: the Einstein Arc relay watching deep galaxies, and the inner plunging rail humming centimeters above the photon sphere.'
      ],
      echoes: [
        { flag: 'ghost_retained', text: 'For the final time, Sora’s borrowed voice speaks inside your headset: "I still remember rain on glass. Whatever you pick, let it be worth the noise."' }
      ],
      director: {
        palette: 'axis-reactive',
        preset: '6',
        params: { spin: 0.86, gravity: 1.14, turbulence: 1.35, plasmaSpeed: 1.25 },
        events: [{ id: 'pulse', delayMs: 500 }]
      },
      choices: [
        {
          label: 'Align with the Einstein Arc relay',
          hint: 'Look outward through the lensed spiral galaxies before deciding.',
          next: 'e3_einstein_council',
          effects: { axes: { memory: 1, diaspora: 1 } }
        },
        {
          label: 'Ride the gantry straight to the Inner Rim',
          hint: 'Stand directly beside frame-dragging spacetime at peak spin.',
          next: 'e3_inner_rim_breach',
          effects: { axes: { synthesis: 2 } }
        }
      ]
    },

    e3_einstein_council: {
      epoch: 3,
      world: 'event-horizon',
      location: 'EINSTEIN ARC · DEEP-FIELD LENS',
      step: 'III · 04',
      title: 'Ghosts of Other Galaxies',
      body: [
        'Through the bent gravitational mirror, distant spiral galaxies stretch into thin cerulean eyebrows. Each arc holds worlds that have never heard of wet Los Angeles, brutalist sand, or the glass bead that steered your species across four hundred thousand years.',
        'The console displays your entire lineage in four crisp lines: what you kept, what you scattered, what you merged, and what you broke. Ahead lies the Razor—the thin line dividing memory from silence.'
      ],
      director: {
        palette: 'gold',
        preset: '4',
        params: { spin: 0.88, gravity: 1.22, turbulence: 1.28, diskBrightness: 1.15 },
        events: []
      },
      choices: [
        {
          label: 'Take the edge-on alignment for the final verdict',
          hint: 'Enter the Razor plane and settle the Long Meridian.',
          next: 'e3_reckoning'
        }
      ]
    },

    e3_inner_rim_breach: {
      epoch: 3,
      world: 'event-horizon',
      location: 'INNER RIM · 11.4 RADII · HIGH SPIN',
      step: 'III · 04',
      title: 'Where Space Drags Like Iron',
      body: [
        'At eleven radii the shadow stops looking spherical; Kerr spin flattens its approaching flank into an iron D carved out of incandescent redshift. Frame-dragging hums through every bulkhead bolt as plasma filaments rip apart before plunging inward.',
        'An eruption arcs off the inner corona, painting the deck scarlet and blinding white. The station has three minutes before its orbit commits permanently. Pull the final lock.'
      ],
      director: {
        palette: 'crimson',
        preset: '3',
        params: { spin: 0.94, gravity: 1.28, turbulence: 1.65, plasmaSpeed: 1.65, diskBrightness: 1.28 },
        events: [
          { id: 'flare', delayMs: 400 },
          { id: 'pulse', delayMs: 2200 }
        ]
      },
      choices: [
        {
          label: 'Level the hull onto the Razor horizon',
          hint: 'Commit the Index at exact equatorial balance.',
          next: 'e3_reckoning'
        }
      ]
    },

    e3_reckoning: {
      epoch: 3,
      world: 'event-horizon',
      location: 'EDGE-ON RAZOR · FINAL ALIGNMENT',
      step: 'III · 05',
      title: 'The End of Prediction',
      body: [
        'The accretion disk narrows into a single blade of white heat bisecting the dark ring. Outside, time rushes ahead by centuries with every heartbeat. Inside, four doors stand unlatched on the Meridian console—each faithful to a different piece of what humanity carried out of the rain.',
        'The equation is complete. Only the ending remains unwritten.'
      ],
      director: {
        palette: 'axis-reactive',
        preset: '2',
        params: { spin: 0.92, gravity: 1.25, turbulence: 1.4, plasmaSpeed: 1.35, diskTilt: -1.7 },
        events: [{ id: 'pulse', delayMs: 700 }],
        caption: { text: 'THE LONG MERIDIAN CONVERGES', sub: 'CHOOSE THE FINAL HORIZON', durationMs: 4500 }
      },
      choices: [
        {
          label: 'Lock the chronicle inside the n=2 photon ring forever',
          hint: 'Leave an indestructible lighthouse of pure memory for whoever comes next.',
          next: 'ending_archive',
          echoTag: 'foundation_hidden',
          echoLabel: 'SECOND LEDGER',
          effects: { axes: { memory: 2 } }
        },
        {
          label: 'Fire a billion radio seeds out along the Doppler beam',
          hint: 'Scatter unedited human curiosity into every dark galaxy beyond the rim.',
          next: 'ending_diaspora',
          echoTag: 'guild_broken',
          echoLabel: 'FREE FLOTILLAS',
          effects: { axes: { diaspora: 2 } }
        },
        {
          label: 'Cross the event horizon with the woven voices of three epochs',
          hint: 'Step past linear history into the quiet geometry on the far side.',
          next: 'ending_synthesis',
          echoTag: 'throne_merged',
          echoLabel: 'IMPERIAL SYNTHESIS',
          effects: { axes: { synthesis: 2 } }
        },
        {
          label: 'Erase the predictive equation and return to ordinary stars',
          hint: 'Free every future generation from being mapped before they are born.',
          next: 'ending_mortal',
          echoTag: 'cipher_shattered',
          echoLabel: 'BROKEN BIO-KEY',
          effects: { axes: { memory: -1, synthesis: -1 } }
        }
      ]
    },

    /* ================= FOUR DISTINCT ENDINGS ================= */
    ending_archive: {
      epoch: 3,
      world: 'event-horizon',
      isEnding: true,
      endingNumber: 1,
      location: 'PHOTON SPHERE · ETERNAL LIGHTHOUSE',
      step: 'END · I',
      title: 'The Archive of Ash',
      body: [
        'You etch every raindrop, every sandstone oath, and every broken empire into a laser-locked mirror folded along the critical photon orbit. The light goes pale silver and serene—neither rushing inward nor vanishing outward.',
        'Long after our species has cooled into dust and rumor, a traveler from another spiral arm will glance into the ring and hear three voices argue gently in the dark: how to remember without turning memory into a cage.'
      ],
      director: {
        palette: 'pale',
        preset: '8',
        params: { spin: 0.62, gravity: 1.04, turbulence: 0.85, plasmaSpeed: 0.45, diskBrightness: 1.05 },
        events: [],
        caption: { text: 'NOTHING THAT IS WITNESSED TRULY ENDS.', sub: 'ENDING I · THE ARCHIVE OF ASH', durationMs: 0 }
      },
      choices: []
    },

    ending_diaspora: {
      epoch: 3,
      world: 'event-horizon',
      isEnding: true,
      endingNumber: 2,
      location: 'DOPPLER JET · OUTER GALAXIES',
      step: 'END · II',
      title: 'The Thousand Meridians',
      body: [
        'You slit the containment glass and push the entire Index into the approaching blue shear. It shatters cleanly into a billion narrow packets, each riding the relativistic wind outward across empty black oceans between clusters.',
        'No two worlds will ever assemble the same chapter. Some will build citadels of glass, some of dune-stone, some of rain and neon. All of them will inherit the single best gift you kept alive: an unfinished horizon.'
      ],
      director: {
        palette: 'blue',
        preset: '5',
        params: { spin: 0.88, gravity: 1.15, turbulence: 1.25, plasmaSpeed: 1.25, diskBrightness: 1.2 },
        events: [{ id: 'flare', delayMs: 500 }],
        caption: { text: 'SCATTERED LIGHT STILL FINDS A SHORE.', sub: 'ENDING II · THE THOUSAND MERIDIANS', durationMs: 0 }
      },
      choices: []
    },

    ending_synthesis: {
      epoch: 3,
      world: 'event-horizon',
      isEnding: true,
      endingNumber: 3,
      location: 'EVENT HORIZON · CROSSING POINT',
      step: 'END · III',
      title: 'The Second Shore',
      body: [
        'You do not jettison the Index, and you do not preserve it behind glass. You bind the station’s clocks, Sora’s borrowed cadence, the stone harmonies of the Citadel, and your own pulse into a single coherent wave—and kill the thrusters.',
        'The rim blooms violet and electric blue as frame-dragging turns forward into everywhere. Whatever waits past the horizon is no longer strictly human, no longer strictly machine, and no longer afraid of the dark.'
      ],
      director: {
        palette: 'violet',
        preset: '3',
        params: { spin: 0.96, gravity: 1.32, turbulence: 1.55, plasmaSpeed: 1.45, diskBrightness: 1.3 },
        events: [{ id: 'flare', delayMs: 350 }, { id: 'pulse', delayMs: 1800 }],
        caption: { text: 'TIME WAS ONLY THE FIRST LANGUAGE.', sub: 'ENDING III · THE SECOND SHORE', durationMs: 0 }
      },
      choices: []
    },

    ending_mortal: {
      epoch: 3,
      world: 'event-horizon',
      isEnding: true,
      endingNumber: 4,
      location: 'FAR DRIFT · ORDINARY STARS',
      step: 'END · IV',
      title: 'The Quiet Sun',
      body: [
        'You strike the deletion latch twice until the glass bead goes dark and cool between your fingers. No prophecy. No imperial calculus. No shadow ledger bending children’s lives before they draw breath.',
        'The spinning fury slows to a warm ember gold against quiet stars. You climb into the lifeboat, turn your back on the singularity, and point the nose toward an unmapped yellow sun where nobody knows what tomorrow will bring.'
      ],
      director: {
        palette: 'gold',
        preset: '7',
        params: { spin: 0.36, gravity: 0.88, turbulence: 0.65, plasmaSpeed: 0.55, diskBrightness: 0.96 },
        events: [],
        caption: { text: 'TO BE UNMAPPED IS TO BE FREE.', sub: 'ENDING IV · THE QUIET SUN', durationMs: 0 }
      },
      choices: []
    }
  }
};
