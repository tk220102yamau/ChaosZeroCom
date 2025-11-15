
import React, { useState, useMemo, useCallback, useEffect } from 'react';
import type { Item, PredefinedItems } from './types';

// 1-5の試行回数の基本
const basicProgression = [0, 10, 30, 50, 70];
// 開始・ヒラメキの削除用の特殊な進行
const specialDeleteProgression = [20, 30, 50, 70, 90];

// 計算の基礎となるデータ（入手、変換、および特殊なルールを持つ削除のみ定義）
const BASE_DATA: PredefinedItems = {
  '開始': {
    // 'コピー'は基礎進行ルールで生成
    '削除': specialDeleteProgression,
  },
  'ヒラメキ': {
    // 'コピー', '削除'は基礎進行ルールで生成
  },
  '神ヒラメキ': {
    '入手': [20], // これはgeneratePredefinedItemsで上書きされる
    // 'コピー', '削除'は「入手点+基礎進行」ルールで生成
  },
  '共有': {
    '入手': [20],
    '変換': [30],
    // 'コピー'は「入手点+基礎進行」ルールで生成
    // '削除'は基礎進行ルールで生成
  },
  '共有✨': {
    '入手': [30],
    '変換': [40],
    // 'コピー'は「入手点+基礎進行」ルールで生成
    // '削除'は基礎進行ルールで生成
  },
  'モンスター': {
    '入手': [80],
    '変換': [90],
    // 'コピー', '削除'は「入手点+基礎進行」ルールで生成
  },
  'モンスター✨': {
    '入手': [90],
    '変換': [100],
     // 'コピー', '削除'は「入手点+基礎進行」ルールで生成
  },
  '禁忌': {
    '入手': [20],
  },
};

// ルールに基づいてポイントデータを動的に生成する
const generatePredefinedItems = (): PredefinedItems => {
    const generatedItems: PredefinedItems = JSON.parse(JSON.stringify(BASE_DATA));

    // 神ヒラメキの入手ポイントを 20 * 試行回数 (1-10回) で計算
    const kamiHiramekiAcquisitionPoints: number[] = [];
    for (let i = 1; i <= 10; i++) {
        kamiHiramekiAcquisitionPoints.push(20 * i);
    }
    if (generatedItems['神ヒラメキ']) {
        generatedItems['神ヒラメキ']['入手'] = kamiHiramekiAcquisitionPoints;
    }


    // ルール1: 特定カードのコピー・削除ルールを定義
    generatedItems['開始']['コピー'] = basicProgression;
    generatedItems['ヒラメキ']['コピー'] = basicProgression;
    generatedItems['ヒラメキ']['削除'] = specialDeleteProgression;
    generatedItems['共有']['削除'] = basicProgression;
    generatedItems['共有✨']['削除'] = basicProgression;

    // ルール2: それ以外のカードの削除・コピーは「入手点+基礎進行」
    const itemsForRule2 = [
        '神ヒラメキ', 'モンスター', 'モンスター✨', // コピーと削除の両方を計算
        '共有', '共有✨' // コピーのみ計算
    ];

    for (const itemName of itemsForRule2) {
        const acquisitionPoints = BASE_DATA[itemName]?.['入手'];
        if (!acquisitionPoints || acquisitionPoints.length === 0) continue;

        // 入手点の最初の値のみを基準にする
        const baseAcquisitionPoint = acquisitionPoints[0];
        const calculatedPoints = basicProgression.map(progressionPoint => baseAcquisitionPoint + progressionPoint);

        if (itemName === '共有' || itemName === '共有✨') {
            generatedItems[itemName]['コピー'] = calculatedPoints;
        } else {
            generatedItems[itemName]['コピー'] = calculatedPoints;
            generatedItems[itemName]['削除'] = calculatedPoints;
        }
    }
    
    // UIの表示順を整えるため、プロセスの順序を定義
    const processOrder = ['入手', 'コピー', '削除', '変換'];
    const finalItems: PredefinedItems = {};
    for (const itemName of Object.keys(BASE_DATA)) {
        finalItems[itemName] = {};
        processOrder.forEach(processName => {
            if (generatedItems[itemName][processName]) {
                finalItems[itemName][processName] = generatedItems[itemName][processName];
            }
        });
    }

    return finalItems;
};


const PREDEFINED_ITEMS: PredefinedItems = generatePredefinedItems();


const App: React.FC = () => {
    const [initialState] = useState(() => {
        const params = new URLSearchParams(window.location.search);
        const data = params.get('data');
        const isLocked = params.get('locked') === 'true';

        if (data) {
            try {
                const decodedState = JSON.parse(atob(data));
                return {
                    saveLevel: typeof decodedState.saveLevel === 'number' ? decodedState.saveLevel : 1,
                    items: Array.isArray(decodedState.items) ? decodedState.items : [],
                    isLocked,
                };
            } catch (e) {
                console.error("Failed to parse state from URL", e);
            }
        }

        return { saveLevel: 1, items: [], isLocked };
    });

    const [saveLevel, setSaveLevel] = useState<number>(initialState.saveLevel);
    const [items, setItems] = useState<Item[]>(initialState.items);
    const [isLocked, setIsLocked] = useState<boolean>(initialState.isLocked);
    const [showResetConfirm, setShowResetConfirm] = useState<boolean>(false);
    
    const [isAnimating, setIsAnimating] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);


    const itemNames = useMemo(() => Object.keys(PREDEFINED_ITEMS), []);
    const [selectedItemName, setSelectedItemName] = useState<string>(itemNames[0]);
    
    const availableProcesses = useMemo(() => {
        const allProcesses = PREDEFINED_ITEMS[selectedItemName] ? Object.keys(PREDEFINED_ITEMS[selectedItemName]) : [];
        if (selectedItemName === '開始' || selectedItemName === 'ヒラメキ') {
            return allProcesses.filter(p => p !== '入手' && p !== '変換');
        }
        return allProcesses;
    }, [selectedItemName]);
    
    const [selectedProcess, setSelectedProcess] = useState<string>(availableProcesses[0] || '');
    const [count, setCount] = useState<number>(1);

    const maxCount = useMemo(() => {
        const pointsArray = PREDEFINED_ITEMS[selectedItemName]?.[selectedProcess];
        return pointsArray?.length || 1;
    }, [selectedItemName, selectedProcess]);

    useEffect(() => {
        if (!availableProcesses.includes(selectedProcess)) {
            setSelectedProcess(availableProcesses[0] || '');
        }
        setCount(1);
    }, [availableProcesses, selectedProcess]);


    const maxCapacity = useMemo(() => (saveLevel * 10) + 20, [saveLevel]);
    
    const currentPoints = useMemo(() => {
        return items.reduce((sum, item) => sum + item.totalPoints, 0);
    }, [items]);


    useEffect(() => {
      if (currentPoints > 0) {
        setIsAnimating(true);
        const timer = setTimeout(() => setIsAnimating(false), 600);
        return () => clearTimeout(timer);
      }
    }, [currentPoints]);

    const capacityPercentage = useMemo(() => {
        return maxCapacity > 0 ? (currentPoints / maxCapacity) * 100 : 0;
    }, [currentPoints, maxCapacity]);

    const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setSaveLevel(Number(e.target.value));
    };
    
    const handleItemNameChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        setSelectedItemName(e.target.value);
    };

    const handleProcessChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        setSelectedProcess(e.target.value);
    };

    const handleAddItem = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!selectedItemName || !selectedProcess || count <= 0) return;

        const pointsArray = PREDEFINED_ITEMS[selectedItemName]?.[selectedProcess];
        if (!pointsArray) return;
        
        const itemTotalPoints = pointsArray[count - 1];
        if (itemTotalPoints === undefined) return;

        const futureCurrentPoints = currentPoints + itemTotalPoints;

        if (futureCurrentPoints > maxCapacity) {
            setError(`最大容量 ${maxCapacity}pt を超えてしまいます。`);
            setTimeout(() => setError(null), 3000);
            return;
        }

        setError(null);
        const itemToAdd: Item = {
            id: Date.now(),
            name: selectedItemName,
            process: selectedProcess,
            count: count,
            totalPoints: itemTotalPoints,
        };
        setItems(prevItems => [...prevItems, itemToAdd]);
        setCount(1);
    };

    const handleDeleteItem = useCallback((id: number) => {
        setItems(prevItems => prevItems.filter(item => item.id !== id));
    }, []);

    const handleReset = useCallback(() => {
        if (isLocked) return;
        setShowResetConfirm(true);
    }, [isLocked]);

    const confirmReset = useCallback(() => {
        setSaveLevel(1);
        setItems([]);
        setError(null);
        setShowResetConfirm(false);
    }, []);

    const cancelReset = useCallback(() => {
        setShowResetConfirm(false);
    }, []);

    const toggleLock = useCallback(() => {
        setIsLocked(prev => {
            const newLockedState = !prev;
            const url = new URL(window.location.href);
            if (newLockedState) {
                url.searchParams.set('locked', 'true');
            } else {
                url.searchParams.delete('locked');
            }
            window.history.replaceState({}, '', url.toString());
            return newLockedState;
        });
    }, []);

    const getProgressBarColor = useCallback(() => {
        if (capacityPercentage > 90) return 'bg-red-500';
        if (capacityPercentage > 70) return 'bg-yellow-500';
        return 'bg-indigo-500';
    }, [capacityPercentage]);

    return (
        <div className="h-screen p-4 sm:p-6 lg:p-8 flex flex-col">
            <div className="max-w-7xl mx-auto w-full flex flex-col flex-grow">
                <header className="text-center mb-6 flex-shrink-0 animate-fadeInUp relative">
                    <h1 className="text-4xl sm:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-indigo-600 animate-gradient">
                        カオゼロ計算機
                    </h1>
                     <div className="absolute top-1/2 right-0 -translate-y-1/2 flex items-center">
                        <button
                            onClick={toggleLock}
                            className="p-2 rounded-full text-gray-400 hover:bg-gray-700 hover:text-white transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 focus:ring-indigo-500"
                            title={isLocked ? "ロックを解除" : "編集をロック"}
                            aria-label={isLocked ? "編集ロックを解除する" : "編集をロックする"}
                        >
                            {isLocked ? (
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                                    <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                                </svg>
                            ) : (
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                                    <path d="M7 11V7a5 5 0 0 1 9.9-1"></path>
                                </svg>
                            )}
                        </button>
                    </div>
                </header>

                <main className="grid grid-cols-1 md:grid-cols-5 gap-6 flex-grow min-h-0">
                    {/* Left Column: Control Panel */}
                    <div className="md:col-span-2 flex flex-col animate-fadeInUp" style={{ animationDelay: '200ms', opacity: 0 }}>
                        <div className="bg-gray-800/50 backdrop-blur-sm p-6 rounded-xl shadow-lg shadow-indigo-500/10 border border-gray-700 flex flex-col flex-grow">
                            {/* Settings and Capacity Section */}
                             <section>
                                <div>
                                    <label htmlFor="saveLevel" className="block font-medium text-gray-300">
                                        セーブレベル (a): <span className="font-bold text-white text-lg">{saveLevel}</span>
                                    </label>
                                    <input
                                        id="saveLevel"
                                        type="range"
                                        min="1"
                                        max="13"
                                        value={saveLevel}
                                        onChange={handleSliderChange}
                                        disabled={isLocked}
                                        className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-indigo-500 mt-1 disabled:opacity-50 disabled:cursor-not-allowed"
                                    />
                                </div>
                                <div className="mt-4 pt-4 border-t border-gray-700/50">
                                    <div className="text-center text-lg">
                                        <span className="font-semibold text-gray-300">最大容量: </span>
                                        <span className="font-bold text-2xl text-indigo-400">{maxCapacity} pt</span>
                                    </div>
                                    <div className="mt-2">
                                        <div className="flex justify-between mb-1 text-sm font-medium text-gray-400">
                                        <span>現在の使用量</span>
                                        <span>{currentPoints} / {maxCapacity} pt</span>
                                        </div>
                                        <div className="w-full bg-gray-700 rounded-full h-4 border border-gray-600 overflow-hidden">
                                            <div
                                                className={`h-full rounded-full transition-all duration-500 ${getProgressBarColor()}`}
                                                style={{ width: `${Math.min(capacityPercentage, 100)}%` }}
                                            ></div>
                                        </div>
                                    </div>
                                    <div className="mt-4">
                                        <button 
                                            onClick={handleReset}
                                            disabled={isLocked}
                                            className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-4 rounded-md transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 focus:ring-red-500 transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:bg-red-600"
                                        >
                                            リセット
                                        </button>
                                    </div>
                                </div>
                            </section>

                            {/* Add New Card Section */}
                            <section className="mt-6 pt-6 border-t border-gray-700/50">
                                <h3 className="text-lg font-semibold text-indigo-300 mb-4">新規カード追加</h3>
                                <form onSubmit={handleAddItem} className="space-y-4">
                                    <div>
                                        <label htmlFor="item-name-select" className="block text-sm font-medium text-gray-300 mb-1">カード名</label>
                                        <select 
                                        id="item-name-select"
                                        value={selectedItemName} 
                                        onChange={handleItemNameChange} 
                                        disabled={isLocked}
                                        className="w-full bg-gray-700 border border-gray-600 rounded-md shadow-sm py-2 px-3 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                        {itemNames.map(name => (
                                            <option key={name} value={name}>{name}</option>
                                        ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label htmlFor="item-process-select" className="block text-sm font-medium text-gray-300 mb-1">処理</label>
                                        <select 
                                        id="item-process-select"
                                        value={selectedProcess} 
                                        onChange={handleProcessChange}
                                        className="w-full bg-gray-700 border border-gray-600 rounded-md shadow-sm py-2 px-3 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition disabled:opacity-50 disabled:cursor-not-allowed"
                                        disabled={availableProcesses.length === 0 || isLocked}
                                        >
                                        {availableProcesses.map(process => {
                                            return (
                                                <option key={process} value={process}>
                                                    {process}
                                                </option>
                                            );
                                        })}
                                        </select>
                                    </div>
                                    <div>
                                        <label htmlFor="item-count" className="block text-sm font-medium text-gray-300 mb-1">回数</label>
                                        <div className="flex items-center justify-center bg-gray-700 border border-gray-600 rounded-md shadow-sm h-[42px]">
                                            <button
                                                type="button"
                                                onClick={() => setCount(prev => Math.max(1, prev - 1))}
                                                disabled={count <= 1 || isLocked}
                                                className="px-4 py-1 text-xl font-bold text-white bg-gray-700 rounded-l-md hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                                aria-label="回数を減らす"
                                            >
                                                -
                                            </button>
                                            <span id="item-count" className="flex-grow text-center font-semibold text-white bg-gray-700 py-2 select-none">
                                                {count}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => setCount(prev => Math.min(maxCount, prev + 1))}
                                                disabled={count >= maxCount || isLocked}
                                                className="px-4 py-1 text-xl font-bold text-white bg-gray-700 rounded-r-md hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                                aria-label="回数を増やす"
                                            >
                                                +
                                            </button>
                                        </div>
                                    </div>
                                    <button 
                                        type="submit" 
                                        disabled={isLocked}
                                        className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-4 rounded-md transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 focus:ring-indigo-500 transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:bg-indigo-600"
                                    >
                                        カード追加
                                    </button>
                                    <div className="h-6 text-center">
                                        {error && (
                                            <p className="text-red-400 font-semibold animate-fadeInUp" style={{animationDuration: '0.5s'}} role="alert">
                                                {error}
                                            </p>
                                        )}
                                    </div>
                                </form>
                            </section>
                        </div>
                    </div>

                    {/* Right Column: Card List */}
                    <section className="md:col-span-3 bg-gray-800/50 backdrop-blur-sm p-6 rounded-xl shadow-lg shadow-indigo-500/10 border border-gray-700 flex flex-col min-h-0 animate-fadeInUp" style={{ animationDelay: '400ms', opacity: 0 }}>
                        {/* Fix: Changed hh2 to h2 to fix invalid JSX element error. */}
                        <h2 className="text-2xl font-semibold mb-4 text-indigo-300 flex-shrink-0">カードリスト</h2>
                        <div className="overflow-auto flex-grow bg-gray-900/50 rounded-md border border-gray-700/50">
                            <table className="min-w-full divide-y divide-gray-700">
                                <thead className="bg-gray-800 sticky top-0 z-10">
                                    <tr>
                                        <th scope="col" className="py-3.5 px-4 text-left text-sm font-semibold text-gray-300">カード名</th>
                                        <th scope="col" className="py-3.5 px-4 text-left text-sm font-semibold text-gray-300">処理</th>
                                        <th scope="col" className="py-3.5 px-4 text-left text-sm font-semibold text-gray-300">回数</th>
                                        <th scope="col" className="py-3.5 px-4 text-left text-sm font-semibold text-gray-300">合計ポイント (pt)</th>
                                        <th scope="col" className="relative py-3.5 px-4"><span className="sr-only">削除</span></th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-700">
                                    {items.length > 0 ? items.map((item) => (
                                        <tr key={item.id} className="hover:bg-gray-700/50 transition-colors duration-200">
                                            <td className="whitespace-nowrap py-4 px-4 text-sm font-medium text-white">{item.name}</td>
                                            <td className="whitespace-nowrap py-4 px-4 text-sm text-gray-300">{item.process}</td>
                                            <td className="whitespace-nowrap py-4 px-4 text-sm text-gray-300">{item.count}</td>
                                            <td className="whitespace-nowrap py-4 px-4 text-sm font-semibold text-indigo-400">{item.totalPoints}</td>
                                            <td className="whitespace-nowrap py-4 px-4 text-sm text-right">
                                                <button 
                                                    onClick={() => handleDeleteItem(item.id)}
                                                    disabled={isLocked}
                                                    className="text-red-400 hover:text-red-500 transition-all duration-300 transform hover:scale-110 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:text-red-400"
                                                    aria-label={`${item.name}を削除`}
                                                >
                                                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                                    <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm4 0a1 1 0 012 0v6a1 1 0 11-2 0V8z" clipRule="evenodd" />
                                                  </svg>
                                                </button>
                                            </td>
                                        </tr>
                                    )) : (
                                        <tr>
                                            <td colSpan={5} className="text-center py-8 text-gray-500">まだカードが追加されていません。</td>
                                        </tr>
                                    )}
                                </tbody>
                                <tfoot className={`bg-gray-800 sticky bottom-0 transition-opacity duration-300 ${items.length > 0 ? 'opacity-100' : 'opacity-0'}`}>
                                    <tr>
                                      <td colSpan={3} className="px-4 py-3 text-right font-semibold text-gray-300">総合計:</td>
                                      <td className="px-4 py-3 font-bold text-lg text-indigo-300">
                                        <span className={isAnimating ? 'animate-pulse-highlight' : ''}>{currentPoints}</span> pt
                                      </td>
                                      <td></td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </section>
                </main>
            </div>
            {showResetConfirm && (
                <div 
                    className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 animate-fadeIn"
                    onClick={cancelReset}
                    aria-labelledby="reset-dialog-title"
                    role="dialog"
                    aria-modal="true"
                >
                    <div 
                        className="bg-gray-800 rounded-xl shadow-2xl shadow-indigo-500/20 border border-gray-700 max-w-sm w-full p-6 m-4 animate-scaleIn"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <h2 id="reset-dialog-title" className="text-xl font-bold text-white">リセット確認</h2>
                        <p className="mt-2 text-gray-300">
                            本当にリセットしますか？セーブレベルと全てのカードが初期状態に戻ります。この操作は取り消せません。
                        </p>
                        <div className="mt-6 flex justify-end space-x-4">
                            <button
                                onClick={cancelReset}
                                className="px-4 py-2 rounded-md bg-gray-600 text-white font-semibold hover:bg-gray-500 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-800 focus:ring-gray-400"
                            >
                                キャンセル
                            </button>
                            <button
                                onClick={confirmReset}
                                className="px-4 py-2 rounded-md bg-red-600 text-white font-semibold hover:bg-red-700 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-800 focus:ring-red-500"
                            >
                                リセットする
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default App;
