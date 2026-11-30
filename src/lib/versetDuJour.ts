/**
 * Verset du jour de la page de connexion.
 *
 * Le même pour tous les membres un jour donné : l'index tourne avec le rang du
 * jour dans l'année. Logique pure, extraite de `LoginPage` pour être partagée
 * avec la réinitialisation du mot de passe et testée.
 */

export interface Verset {
  texte: string;
  ref: string;
}

export const VERSETS: readonly Verset[] = [
  { texte: "Chantez à l'Éternel un cantique nouveau ! Que toute la terre célèbre l'Éternel !", ref: "Psaumes 96.1" },
  { texte: "L'Éternel est ma force et mon bouclier ; en lui mon cœur se confie.", ref: "Psaumes 28.7" },
  { texte: "Louez l'Éternel, car il est bon, car sa grâce dure à toujours !", ref: "Psaumes 106.1" },
  { texte: "Que tout ce qui respire loue l'Éternel ! Louez l'Éternel !", ref: "Psaumes 150.6" },
  { texte: "Je me réjouis en l'Éternel, mon âme est dans l'allégresse à cause de mon Dieu.", ref: "Ésaïe 61.10" },
  { texte: "Chantez à Dieu, célébrez son nom, frayez la route à celui qui s'avance dans les déserts.", ref: "Psaumes 68.5" },
  { texte: "Soyez toujours dans la joie, priez sans cesse, rendez grâces en toutes choses.", ref: "1 Thessaloniciens 5.16-18" },
  { texte: "L'Éternel est ma lumière et mon salut, de qui aurais-je crainte ?", ref: "Psaumes 27.1" },
  { texte: "Parlez-vous mutuellement par des psaumes, par des hymnes et par des cantiques spirituels.", ref: "Éphésiens 5.19" },
  { texte: "Voici le jour que l'Éternel a fait : réjouissons-nous et soyons dans l'allégresse !", ref: "Psaumes 118.24" },
  { texte: "Béni soit l'Éternel, car il a entendu la voix de mes supplications.", ref: "Psaumes 28.6" },
  { texte: "Je louerai l'Éternel de tout mon cœur, je raconterai toutes tes merveilles.", ref: "Psaumes 9.2" },
  { texte: "Car l'Éternel est bon ; sa grâce dure toujours, et sa fidélité de génération en génération.", ref: "Psaumes 100.5" },
  { texte: "Chantez à l'Éternel, vous qui l'aimez, célébrez le souvenir de sa sainteté.", ref: "Psaumes 30.5" },
  { texte: "Réjouissez-vous dans le Seigneur en tout temps ; je le dis encore, réjouissez-vous !", ref: "Philippiens 4.4" },
  { texte: "Rendez grâces à l'Éternel, invoquez son nom, faites connaître ses œuvres parmi les peuples !", ref: "Psaumes 105.1" },
  { texte: "Grand est l'Éternel et très digne de louanges, dans la ville de notre Dieu.", ref: "Psaumes 48.2" },
  { texte: "Ma bouche est remplie de ta louange, de ta gloire, tout le jour.", ref: "Psaumes 71.8" },
  { texte: "Entrez dans ses portes avec des actions de grâces, dans ses parvis avec des louanges !", ref: "Psaumes 100.4" },
  { texte: "Et la paix de Dieu, qui surpasse toute intelligence, gardera vos cœurs et vos pensées en Jésus-Christ.", ref: "Philippiens 4.7" },
  { texte: "Heureux le peuple dont l'Éternel est le Dieu, le peuple qu'il a choisi pour être son héritage !", ref: "Psaumes 33.12" },
  { texte: "Ne crains rien, car je suis avec toi ; ne promène pas des regards inquiets, car je suis ton Dieu.", ref: "Ésaïe 41.10" },
  { texte: "L'Éternel accomplira son œuvre pour moi. Éternel, ta grâce dure toujours.", ref: "Psaumes 138.8" },
  { texte: "Célébrons avec joie l'Éternel, poussons des cris d'allégresse vers le rocher de notre salut.", ref: "Psaumes 95.1" },
  { texte: "Je chante ta force, je célèbre chaque matin ton amour, car tu as été mon refuge.", ref: "Psaumes 59.17" },
  { texte: "C'est lui qui est notre Dieu, et nous sommes le peuple de son pâturage, le troupeau conduit par sa main.", ref: "Psaumes 95.7" },
  { texte: "Tout ce que vous faites en parole ou en œuvre, faites-le au nom du Seigneur Jésus.", ref: "Colossiens 3.17" },
  { texte: "L'Éternel est mon berger : je ne manquerai de rien.", ref: "Psaumes 23.1" },
  { texte: "Confie-toi en l'Éternel de tout ton cœur, et ne t'appuie pas sur ta sagesse.", ref: "Proverbes 3.5" },
  { texte: "Cherchez l'Éternel et sa force, cherchez continuellement sa face.", ref: "Psaumes 105.4" },
  { texte: "Je puis tout par celui qui me fortifie.", ref: "Philippiens 4.13" },
  { texte: "Que votre parole soit toujours accompagnée de grâce, assaisonnée de sel.", ref: "Colossiens 4.6" },
  { texte: "L'Éternel te bénisse et te garde ! L'Éternel fasse briller sa face sur toi et t'accorde sa grâce !", ref: "Nombres 6.24-25" },
  { texte: "Mais ceux qui se confient en l'Éternel renouvellent leur force. Ils prennent le vol comme les aigles.", ref: "Ésaïe 40.31" },
  { texte: "Il a mis dans ma bouche un cantique nouveau, une louange à notre Dieu.", ref: "Psaumes 40.4" },
  { texte: "Tu m'enseignes le sentier de la vie ; il y a d'abondantes joies devant ta face.", ref: "Psaumes 16.11" },
  { texte: "L'amour de Dieu a été répandu dans nos cœurs par le Saint-Esprit qui nous a été donné.", ref: "Romains 5.5" },
  { texte: "Chantez à l'Éternel un cantique nouveau, car il a fait des merveilles.", ref: "Psaumes 98.1" },
  { texte: "Que les nations se réjouissent et se livrent à l'allégresse, car tu jugeras les peuples avec droiture.", ref: "Psaumes 67.5" },
  { texte: "Tes commandements sont merveilleux, aussi mon âme les observe.", ref: "Psaumes 119.129" },
  { texte: "Qu'ils louent son nom dans la danse, qu'ils chantent ses louanges avec le tambourin et la harpe.", ref: "Psaumes 149.3" },
  { texte: "Ne vous conformez pas au siècle présent, mais soyez transformés par le renouvellement de l'intelligence.", ref: "Romains 12.2" },
  { texte: "Comme le cerf soupire après des courants d'eau, ainsi mon âme soupire après toi, ô Dieu.", ref: "Psaumes 42.2" },
  { texte: "Dieu est amour, et celui qui demeure dans l'amour demeure en Dieu et Dieu demeure en lui.", ref: "1 Jean 4.16" },
  { texte: "Avec ma voix je crie à l'Éternel, avec ma voix je supplie l'Éternel.", ref: "Psaumes 142.2" },
  { texte: "Goûtez et voyez combien l'Éternel est bon ! Heureux l'homme qui cherche en lui son refuge !", ref: "Psaumes 34.9" },
  { texte: "Bénis l'Éternel, ô mon âme, et n'oublie aucun de ses bienfaits !", ref: "Psaumes 103.2" },
  { texte: "Que toute la gloire soit pour Dieu et non pour nous, à cause de son amour et de sa fidélité.", ref: "Psaumes 115.1" },
  { texte: "L'Éternel est proche de tous ceux qui l'invoquent, de tous ceux qui l'invoquent avec sincérité.", ref: "Psaumes 145.18" },
  { texte: "Souvenez-vous des merveilles qu'il a faites, de ses prodiges et des jugements de sa bouche.", ref: "Psaumes 105.5" },
  { texte: "La joie de l'Éternel sera votre force.", ref: "Néhémie 8.10" },
  { texte: "C'est en lui que nous avons la vie, le mouvement et l'être.", ref: "Actes 17.28" },
  { texte: "Je t'aime, Éternel, ma force. L'Éternel est mon rocher, ma forteresse et mon libérateur.", ref: "Psaumes 18.2-3" },
  { texte: "Pour moi, que je ne me glorifie jamais de rien, sinon de la croix de notre Seigneur Jésus-Christ.", ref: "Galates 6.14" },
  { texte: "Nous avons connu l'amour de Dieu, et nous y avons cru. Dieu est amour.", ref: "1 Jean 4.16" },
  { texte: "Glorifiez l'Éternel avec moi, et exaltons son nom tous ensemble.", ref: "Psaumes 34.4" },
  { texte: "L'Éternel est grand et très digne de louanges, sa grandeur est insondable.", ref: "Psaumes 145.3" },
  { texte: "Je mettrai en toi mon espérance, car tu es mon refuge, ma forteresse, mon Dieu en qui je me confie.", ref: "Psaumes 91.2" },
  { texte: "Que l'Éternel, le Dieu de vos pères, vous multiplie mille fois autant et vous bénisse comme il vous l'a promis.", ref: "Deutéronome 1.11" },
  { texte: "Le Seigneur ta grâce est infinie, et ton enseignement est ma vérité.", ref: "Psaumes 119.160" },
  { texte: "Que tout ce qui a souffle loue l'Éternel dans le lieu de sa sainteté !", ref: "Psaumes 150.1" },
  { texte: "Heureux tous ceux qui cherchent refuge en lui !", ref: "Psaumes 2.12" },
  { texte: "Que vos cœurs soient inondés de toute paix et joie par la foi.", ref: "Romains 15.13" },
  { texte: "Élève ta voix avec force, Jérusalem, héraut de bonnes nouvelles, élève-la, ne crains pas.", ref: "Ésaïe 40.9" },
];

/** Rang du jour dans l'année, 1 pour le 1er janvier, en heure locale. */
export function rangDuJour(d: Date): number {
  const debut = new Date(d.getFullYear(), 0, 0);
  return Math.floor((d.getTime() - debut.getTime()) / 86_400_000);
}

export function versetDuJour(d: Date = new Date()): Verset {
  return VERSETS[rangDuJour(d) % VERSETS.length];
}
